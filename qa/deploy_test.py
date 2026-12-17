"""Black-box packaging test. Every write, port and certificate is temporary and local."""
from pathlib import Path
import gzip
import base64
import hashlib
import http.client
import os
import re
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import time
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
NAME="www.iskiing.me"
SCRATCH=Path(os.environ.get("OSSTACK_SCRATCH_ROOT",Path(tempfile.gettempdir())/"osstack"))
NGINX=os.environ.get("NGINX_BIN")


def run(*cmd,allow_fail=False):
    p=subprocess.run(cmd,capture_output=True,text=True,timeout=120)
    assert (p.returncode!=0)==allow_fail,(cmd,p.returncode,p.stdout,p.stderr)
    return p.stdout


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        return s.getsockname()[1]


def get(port,path,context=None,headers=None,host=NAME):
    client=http.client.HTTPConnection("127.0.0.1",port,timeout=5)
    if context:
        sock=socket.create_connection(("127.0.0.1",port),timeout=5)
        client.sock=context.wrap_socket(sock,server_hostname=host)
    try:
        client.request("GET",path,headers={"Host":host,**(headers or {})})
        res=client.getresponse()
        return res.status,dict((k.lower(),v) for k,v in res.getheaders()),res.read()
    finally:
        client.close()


def validate_http(port,context=None):
    status,h,content=get(port,"/?view=ski&route=HP",context)
    assert status==200 and "云顶".encode() in content and h["x-content-type-options"]=="nosniff"
    assert "<title>爱滑雪么 · iskiing.me</title>".encode() in content
    script=re.search(rb'<script data-loader\b[^>]*>(.*?)</script>',content,re.DOTALL)[1]
    digest=base64.b64encode(hashlib.sha256(script).digest()).decode()
    assert "'sha256-"+digest+"'" in h["content-security-policy"]
    assert "wasm-unsafe-eval" in h["content-security-policy"]
    assert "no-cache" in h["cache-control"] or "max-age=0" in h["cache-control"]
    status,h,b=get(port,"/carve/?from=timeline",context)
    assert status==200 and b'data-demo=' in b and b'/carve/cover.jpg' in b
    assert "<title>爱滑雪么 · 云顶单板刻滑 | iskiing.me</title>".encode() in b
    assert script in b and "'sha256-"+digest+"'" in h["content-security-policy"]
    status,h,b=get(port,"/carve/cover.jpg",context)
    assert status==200 and h["content-type"]=="image/jpeg" and b.startswith(b"\xff\xd8")
    status,h,b=get(port,"/globe.jpg",context)
    assert status==200 and h["content-type"]=="image/jpeg" and b.startswith(b"\xff\xd8")
    for film in ("descent","miniature"):
        path="/films/"+film+".mp4"
        raw=ROOT/"dist"/path[1:]
        for interval,offset in [("4-7",4),("-4",raw.stat().st_size-4)]:
            status,h,b=get(port,path,context,{"Range":"bytes="+interval})
            assert status==206 and h["content-type"]=="video/mp4" and h["content-range"].startswith("bytes %d-"%offset)
            with raw.open("rb") as f:
                f.seek(offset)
                assert b==f.read(4)
        assert get(port,path,context,{"Range":"bytes=999999999-"})[0]==416
    status,h,b=get(port,"/resorts/yunding/model.glb",context)
    assert b[:4]==b"glTF" and status==200 and h["content-type"]=="model/gltf-binary"
    assert hashlib.sha256(b).digest()==hashlib.sha256((ROOT/"dist/resorts/yunding/model.glb").read_bytes()).digest()
    status,h,b=get(port,"/resorts/yunding/atlas.json",context)
    assert status==200 and h["content-type"].startswith("application/json")
    for path in ["/missing.glb","/release.py","/SHA256SUMS","/.env","/resorts/yunding/missing"]:
        assert get(port,path,context)[0]==404,path


def nginx_test(base,package,site):
    prefix=base/"server"
    (prefix/"logs").mkdir(parents=True)
    (prefix/"other").mkdir()
    (prefix/"other/index.html").write_text("untouched")
    (site/"acme/.well-known/acme-challenge").mkdir(parents=True)
    (site/"acme/.well-known/acme-challenge/probe").write_text("ready")
    def temporary_certificate(host):
        key=prefix/(host+".key")
        cert=prefix/(host+".crt")
        names="DNS:"+host+(",IP:127.0.0.1" if host==NAME else "")
        run("openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN="+host,
            "-addext","subjectAltName="+names,"-keyout",str(key),"-out",str(cert))
        return key,cert,ssl.create_default_context(cafile=str(cert))
    key,cert,context=temporary_certificate(NAME)
    other_key,other_cert,other_ctx=temporary_certificate("existing.invalid")
    for tls in (False,True):
        port,secure=free_port(),free_port()
        template=(package/("nginx-https.conf" if tls else "nginx-http.conf")).read_text()
        content=(template.replace("/srv/www.iskiing.me",str(site))
            .replace("/etc/letsencrypt/live/www.iskiing.me/fullchain.pem",str(cert))
            .replace("/etc/letsencrypt/live/www.iskiing.me/privkey.pem",str(key))
            .replace("listen 80;","listen 127.0.0.1:%d;"%port)
            .replace("listen 443 ssl;","listen 127.0.0.1:%d ssl;"%secure))
        # The other virtual host serves different content and uses a different
        # certificate. Connecting with just that certificate trusted exercises SNI.
        if tls:
            content+=("\nserver { listen 127.0.0.1:%d ssl; server_name existing.invalid; root other;"
                      " ssl_certificate %s; ssl_certificate_key %s; }"%(secure,other_cert,other_key))
        conf=prefix/"nginx.conf"
        conf.write_text("daemon off; master_process off; events { worker_connections 64; }\n"
            "http { access_log off; server { listen 127.0.0.1:%d; server_name existing.invalid; root other; }\n"%port
            +content+"\n}\n")
        options=[NGINX,"-p",str(prefix)+"/","-c",str(conf)]
        run(*options,"-t")
        proc=subprocess.Popen(options,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
        try:
            for _ in range(100):
                try:
                    assert get(port,"/",host="existing.invalid")[2]==b"untouched"
                    break
                except ConnectionRefusedError:time.sleep(.033)
            else:raise RuntimeError("Nginx did not start")
            assert get(port,"/.well-known/acme-challenge/probe")[2]==b"ready"
            if tls:
                s,h,_=get(port,"/?view=tour")
                assert s==301 and h["location"]=="https://www.iskiing.me/?view=tour"
                assert get(secure,"/",other_ctx,host="existing.invalid")[2]==b"untouched"
                assert get(secure,"/resorts/yunding/model.glb",other_ctx,host="existing.invalid")[0]==404
                print("Two HTTPS virtual hosts, separate SNI certificates and roots passed")
            p,c=(secure,context) if tls else (port,None)
            validate_http(p,c)
            status,h,b=get(p,"/featured.pdf",c)
            assert status==200 and h["content-type"].split(";")[0]=="application/pdf"
            assert b==(ROOT/"public/featured.pdf").read_bytes()
            for asset in ["index.html","global/kits.glb","global/cabins.glb","resorts/yunding/atlas.json","resorts/dolomiti/atlas.json"]:
                status,h,b=get(p,"/"+asset,c,{"Accept-Encoding":"gzip"})
                assert status==200 and h["content-encoding"]=="gzip"
                assert b==(ROOT/"dist"/(asset+".gz")).read_bytes(),asset
                assert gzip.decompress(b)==(ROOT/"dist"/asset).read_bytes()
            for path in ["/global/catalog.bin","/global/sites/chongli.bin","/global/kits.glb",
                         "/planet/places.bin","/films/descent.jpg","/resorts/yunding/atlas.json",
                         "/resorts/nz-tasman/site.bin","/resorts/nz-harris/trace.bin","/resorts/niseko/cover.webp"]:
                for suffix,long in [("",False),("?v=bad",False),("?v=1234a56789bcdef0",True)]:
                    status,h,b=get(p,path+suffix,c,{"Accept-Encoding":"gzip"})
                    assert status==200
                    assert ("max-age=31536000" in h["cache-control"])==long,(path,suffix,h["cache-control"])
                    if path.endswith(".bin"):
                        assert "content-encoding" not in h and b==(ROOT/"dist"/path[1:]).read_bytes()
            assert get(p,"/assets/missing-d431cb.js",c)[0]==404
            print("CSP, precompressed responses, versioned caching, poster and movie ranges passed")
            status,h,_=get(p,"/resorts/yunding/atlas.json",c,{"Accept-Encoding":"gzip"})
            assert status==200 and h["content-encoding"]=="gzip"
            glb="/resorts/yunding/model.glb"
            s,h,b=get(p,glb,c,{"Accept-Encoding":"gzip"})
            assert s==200 and h["content-encoding"]=="gzip" and "accept-encoding" in h["vary"].lower()
            raw=(ROOT/"dist"/glb.lstrip("/")).read_bytes()
            assert len(b)<.74*len(raw) and gzip.decompress(b)==raw
            print("Compressed model bytes",len(b),"of",len(raw))
            s,h,b=get(p,glb,c,{"Range":"bytes=0-3"})
            assert s==206 and b==b"glTF"
            if tls and os.environ.get("TEST_NGINX_BROWSER")=="1":
                subprocess.run(["node",str(ROOT/"qa/nginx-browser.mjs"),str(secure),str(cert)],
                               cwd=ROOT,check=True,timeout=150)
        finally:
            proc.terminate()
            proc.wait(timeout=10)
    print("Nginx HTTP + TLS / host isolation / ACME / redirect / byte range / gzip passed")


def test(tmp):
    release=ROOT/"release"
    for kind in ["tencent","static"]:
        with ZipFile(release/(NAME+"-"+kind+".zip")) as z:
            assert z.testzip() is None
            assert not any(i.startswith("/") or ".." in i.split("/") or i.startswith(".") for i in z.namelist())
            z.extractall(tmp/kind)
    package=tmp/"tencent"/NAME
    payload=package/"payload"
    site=tmp/"managed"/NAME
    script=[sys.executable,str(package/"release.py")]
    static=tmp/"static"
    for f in static.rglob("*"):
        if f.is_file():assert f.read_bytes()==(payload/"site"/f.relative_to(static)).read_bytes()
    output=run(*script,"check")
    version=re.search(r"rel-[0-9a-f]{12}",output)[0]
    for action in ["stage","stage","activate"]:
        args=[version] if action=="activate" else []
        run(*script,action,*args,"--root",str(site))
    assert (site/"current/site/index.html").read_bytes()==(static/"index.html").read_bytes()
    assert not (site/"previous").exists()
    run(*script,"rollback","--root",str(site),allow_fail=True)
    unrelated=tmp/"other"/NAME
    unrelated.mkdir(parents=True)
    (unrelated/"index.html").write_text("keep")
    run(*script,"stage","--root",str(unrelated),allow_fail=True)
    assert (unrelated/"index.html").read_text()=="keep" and len(list(unrelated.iterdir()))==1
    proc=subprocess.Popen([sys.executable,str(package/"preview.py"),"--port","0"],stdout=subprocess.PIPE,
        text=True,stderr=subprocess.DEVNULL)
    try:
        line=proc.stdout.readline()
        port=int(re.search(r"127\.0\.0\.1:(\d+)",line)[1])
        validate_http(port)
    finally:
        proc.terminate()
        proc.wait(timeout=10)
    if NGINX:nginx_test(tmp,package,site)
    # Deliberately damage a disposable copy. Validate rejection, then create a
    # second consistent release and demonstrate recovery of the first version.
    (payload/"site/index.html").write_text("<p>disposable</p>")
    (payload/"site/index.html.gz").write_bytes(gzip.compress(b"<p>disposable</p>"))
    run(*script,"stage","--root",str(site),allow_fail=True)
    for folder in [payload,package]:
        manifest=folder/"SHA256SUMS"
        paths=[name.split("  ",1)[1] for name in manifest.read_text().splitlines()]
        manifest.write_text("".join(hashlib.sha256((folder/name).read_bytes()).hexdigest()+"  "+name+"\n" for name in paths))
    new=re.search(r"rel-[0-9a-f]{12}",run(*script,"stage","--root",str(site)))[0]
    assert new!=version
    run(*script,"activate",new,"--root",str(site))
    assert "disposable" in (site/"current/site/index.html").read_text()
    run(*script,"rollback","--root",str(site))
    assert (site/"current/site/index.html").read_bytes()==(static/"index.html").read_bytes()
    print("ZIP equivalence / checksums / preview / isolated stage / activation / rollback passed",version)


if __name__=="__main__":
    SCRATCH.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=SCRATCH,prefix="iskiing-package-") as folder:
        test(Path(folder))
