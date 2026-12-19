#!/usr/bin/env python3
"""Compile published user-country CSVs to an offline, language-only Nginx geo include.

Pass the two SHA-256 digests from the same release's GitHub asset metadata.
Inputs and output stay outside the static web root.
"""
import argparse
from collections import Counter
import csv
from hashlib import sha256
from ipaddress import IPv4Address, IPv6Address, summarize_address_range
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

# Conservative defaults. In multilingual regions without one clear choice
# among the supported languages we defer to the browser, then English.
REGIONS = {
    'zh': 'CN HK MO TW',
    'ja': 'JP',
    'es': 'AR BO CL CO CR CU DO EC ES GQ GT HN MX NI PA PE PR PY SV UY VE',
    'ar': 'AE BH DJ DZ EG EH IQ JO KM KW LB LY MA MR OM PS QA SA SD SO SY TN YE',
    'en': 'AG AI AS AU BB BM BS BZ CA DM FK GB GD GG GI GU GY IE IM JE JM KN KY LC MP MS MT NZ SH SG TC TT US VC VG VI ZA',
}
LANGUAGES = {country: lang for lang, countries in REGIONS.items() for country in countries.split()}


def prefixes(rows, family):
    address = IPv4Address if family == 4 else IPv6Address
    last = -1
    start = None
    previous = None
    for index, values in enumerate(rows, 1):
        if len(values) != 3 or not re.fullmatch('[A-Z]{2}', values[2]):
            raise ValueError('Invalid country record at line %d' % index)
        first, final, code = values
        lo, hi = int(address(first)), int(address(final))
        if lo <= last or lo > hi:
            raise ValueError('Invalid or overlapping range at line %d' % index)
        language = LANGUAGES.get(code)
        if lo != last + 1 or language != previous:
            if previous:
                for network in summarize_address_range(address(start), address(last)):
                    yield str(network), previous
            start = lo
        last, previous = hi, language
    if previous:
        for network in summarize_address_range(address(start), address(last)):
            yield str(network), previous


def compile_file(source, expected, output):
    path = Path(output)
    with NamedTemporaryFile('w', encoding='ascii', dir=path.parent, delete=False) as out:
        try:
            out.write('# user-country from sapics/ip-location-db (PDDL 1.0), grouped by language\n')
            for family, digest in zip((4, 6), expected):
                file = Path(source) / ('user-country-ipv%d.csv' % family)
                if not re.fullmatch('[0-9a-f]{64}', digest) or sha256(file.read_bytes()).hexdigest() != digest:
                    raise ValueError('SHA-256 mismatch for %s' % file)
                out.write('# %s sha256 %s\n' % (file.name, digest))
                counts = Counter()
                with file.open('r', encoding='ascii', newline='') as data:
                    for prefix, language in prefixes(csv.reader(data), family):
                        counts[language] += 1
                        out.write('%s %s;\n' % (prefix, language))
                if set(counts) != set(REGIONS) or min(counts.values()) < 100:
                    raise ValueError('Incomplete IP coverage for IPv%d' % family)
                print('IPv%d' % family, dict(counts))
            out.close()
            Path(out.name).replace(path)
        except Exception:
            Path(out.name).unlink(missing_ok=True)
            raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--sha256', required=True, nargs=2, metavar=('IPV4', 'IPV6'))
    args = parser.parse_args()
    compile_file(args.directory, args.sha256, args.output)
