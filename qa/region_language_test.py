"""Check the server-side language defaults and the actual static entry routes.
Set NGINX_BIN and optionally REGION_TABLE to exercise the compiled IP ranges.
"""
from pathlib import Path
import gzip
from hashlib import sha256
from http.client import HTTPConnection
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'deploy'))
from region_language import LANGUAGES, REGIONS, prefixes, compile_file

NGINX = os.environ.get('NGINX_BIN')
SCRATCH = Path(os.environ.get('OSSTACK_SCRATCH_ROOT', Path(tempfile.gettempdir())/'osstack'))
SCRATCH.mkdir(parents=True, exist_ok=True)


class RegionalLanguages(unittest.TestCase):
    def test_country_lists(self):
        self.assertEqual(len(LANGUAGES), sum(len(x.split()) for x in REGIONS.values()))
        for countries, expected in [
            ('CN TW HK MO', 'zh'), ('JP', 'ja'), ('ES AR MX CL CO PR', 'es'),
            ('EG SA AE MA LB QA DZ', 'ar'), ('US GB AU NZ CA IE', 'en'), ('FR KR BR ZZ', None)
        ]:
            for country in countries.split():
                self.assertEqual(LANGUAGES.get(country), expected)

    def test_no_language_leaks_across_gaps(self):
        sample = [
            ('192.0.2.0','192.0.2.1','CN'), ('192.0.2.2','192.0.2.3','HK'),
            ('192.0.2.5','192.0.2.5','JP'), ('192.0.2.6','192.0.2.6','DE'),
            ('192.0.2.7','192.0.2.7','JP'), ('192.0.2.8','192.0.2.15','US')
        ]
        self.assertEqual(list(prefixes(sample,4)), [
            ('192.0.2.0/30','zh'), ('192.0.2.5/32','ja'), ('192.0.2.7/32','ja'), ('192.0.2.8/29','en')
        ])
        self.assertEqual(list(prefixes([('2001:db8::','2001:db8::ffff','EG')],6)), [('2001:db8::/112','ar')])
        for bad in (sample+sample, [('1.2.3.0','1.2.3.1','cn;')], [('1.2.3.2','1.2.3.0','JP')]):
            with self.assertRaises(ValueError):
                list(prefixes(bad,4))

    def test_invalid_inputs_leave_the_last_good_version_intact(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH) as tmp:
            original=Path(tmp)/'ranges'
            original.write_text('previous')
            data=Path(tmp)/'user-country-ipv4.csv'
            data.write_text('192.0.2.1,192.0.2.2,ES\n')
            for digest in ('0'*64, sha256(data.read_bytes()).hexdigest()):
                with self.assertRaises(ValueError):
                    compile_file(tmp,[digest,'0'*64],original)
                self.assertEqual(original.read_text(),'previous')

    @unittest.skipUnless(NGINX, 'set NGINX_BIN for the Nginx integration test')
    def test_nginx(self):
        with tempfile.TemporaryDirectory(dir=SCRATCH) as tmp:
            folder=Path(tmp)
            (folder/'logs').mkdir()
            src=ROOT/'dist'
            table=os.environ.get('REGION_TABLE')
            if table:
                sample=Path(table).read_text()
            else:
                sample='1.0.1.0/24 zh;\n1.0.16.0/20 ja;\n1.0.0.0/24 en;\n1.178.22.0/24 es;\n1.178.20.0/24 ar;\n2001:200::/32 ja;\n2001:250::/32 zh;\n2001:400::/32 en;\n2001:678:cc::/48 ar;\n2001:504:0:11::/64 es;\n'
            (folder/'language-ranges.conf').write_text(sample)
            with socket.socket() as s:
                s.bind(('127.0.0.1',0))
                port=s.getsockname()[1]
            deployment=(ROOT/'deploy/http.conf.in').read_text().replace('{{SITE}}',(ROOT/'deploy/site.inc').read_text())
            self.assertIn('geo $iskiing_language {',deployment)
            self.assertNotIn('$http_',deployment)
            # Only in this temporary loopback fixture, substitute representative
            # address literals. The production templates always use remote_addr.
            config=(deployment.replace('geo $iskiing_language {','geo $arg_sample $iskiing_language {')
                    .replace('# include /srv/www.iskiing.me/language-ranges.conf;', 'include language-ranges.conf;')
                    .replace('/srv/www.iskiing.me/current/site',str(src)).replace('listen 80;',f'listen 127.0.0.1:{port};'))
            conf=folder/'test.conf'
            conf.write_text('daemon off; master_process off; events {} http { access_log off;\n'+config+'\n}')
            proc=subprocess.Popen([NGINX,'-p',tmp+'/','-c',str(conf)],stderr=subprocess.PIPE)
            try:
                for _ in range(500):
                    if proc.poll() is not None:
                        self.fail(proc.stderr.read().decode()[:1000])
                    try:
                        with socket.create_connection(('127.0.0.1',port),timeout=.25):break
                    except ConnectionRefusedError:time.sleep(.025)
                total=0
                samples={'1.0.1.1':'zh','1.0.16.1':'ja','1.0.0.1':'en','1.178.22.0':'es','1.178.20.0':'ar',
                         '2001:200::':'ja','2001:250::':'zh','2001:400::':'en','2001:678:cc::':'ar',
                         '2001:504:0:11::':'es','127.0.0.1':'','::1':'','192.0.2.0':''}
                for addr,lang in samples.items():
                    for path in ('/','/index.html','/carve/','/carve/index.html'):
                        conn=HTTPConnection('127.0.0.1',port,timeout=4)
                        try:
                            conn.request('GET',path+'?sample='+addr+'&from=timeline',headers={
                                'Host':'www.iskiing.me','Accept-Encoding':'gzip','X-Forwarded-For':'1.0.16.1',
                                'If-Modified-Since':'Wed, 01 Jan 2031 00:00:00 GMT'})
                            res=conn.getresponse()
                            self.assertEqual(res.status,200,(path,addr))
                            self.assertEqual(res.getheader('content-encoding'),'gzip')
                            self.assertIsNone(res.getheader('set-cookie'))
                            self.assertIsNone(res.getheader('etag'))
                            self.assertIn('no-cache',res.getheader('cache-control'))
                            raw=res.read()
                            ref=src/('carve' if '/carve' in path else '')/('index'+('.'+lang if lang else '')+'.html.gz')
                            self.assertEqual(sha256(raw).digest(),sha256(ref.read_bytes()).digest(),(path,addr))
                            self.assertIn(b'data-loader',gzip.decompress(raw))
                            total+=1
                        finally:conn.close()
                print('Nginx entry checks',total,'using', 'production ranges' if table else 'fixture ranges')
            finally:
                if proc.poll() is None:proc.terminate()
                proc.wait(timeout=5)
                proc.stderr.close()


if __name__=='__main__':
    unittest.main()
