"""Cache a dated set of public-domain, CC BY and ODbL source extracts."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import time
from email.utils import parsedate_to_datetime

import requests

from sources import HEADERS, WORK, save

CACHE = WORK / "transport"
GEONAMES = "https://download.geonames.org/export/dump/"
FILES = {
    "airports.csv": "https://davidmegginson.github.io/ourairports-data/airports.csv",
    "admin1CodesASCII.txt": GEONAMES + "admin1CodesASCII.txt",
    "hebei.osm.pbf": "https://download.geofabrik.de/asia/china/hebei/hebei-latest.osm.pbf",
    "china.osm.pbf": "https://download.geofabrik.de/asia/china-latest.osm.pbf",
    "ne_10m_admin_1_states_provinces.zip":
        "https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip",
    "allCountries.zip": GEONAMES + "allCountries.zip",
    "alternateNamesV2.zip": GEONAMES + "alternateNamesV2.zip",
}


def load_record(key):
    return json.loads((CACHE / (key+".json")).read_bytes())


def acquire(name, url):
    path = CACHE / name
    if path.exists():
        with path.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != load_record(name)["sha256"]:
                raise ValueError(f"Damaged cached source: {path}")
        return
    temp = path.with_suffix(path.suffix + ".partial")
    for retry in range(4):
        try:
            start = temp.stat().st_size if temp.exists() else 0
            headers = dict(HEADERS, **{"Accept-Encoding": "identity"})
            if start:
                headers["Range"] = f"bytes={start}-"
            with requests.get(url, headers=headers, stream=True, timeout=(20, 120)) as res:
                res.raise_for_status()
                chunked = res.status_code == 206
                if chunked:
                    m = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", res.headers["Content-Range"])
                    if m is None or int(m[1]) != start:
                        raise ValueError("Invalid resumed transfer")
                    size = int(m[3])
                else:
                    size = int(res.headers["Content-Length"])
                stamp = parsedate_to_datetime(res.headers["Last-Modified"])
                with temp.open("ab" if chunked else "wb") as out:
                    for piece in res.iter_content(1 << 20):
                        out.write(piece)
            if temp.stat().st_size != size:
                raise ValueError("Incomplete transfer")
            with temp.open("rb") as f:
                digest = hashlib.file_digest(f, "sha256").hexdigest()
            save(CACHE / (name+".json"), {
                "date": stamp.date().isoformat(), "url": url, "resolved":res.url,
                "bytes": size, "sha256": digest,
            })
            temp.replace(path)
            print(name, size, digest)
            return
        except (requests.RequestException, OSError) as e:
            if retry == 3:
                raise
            print("Retry", name, e)
            time.sleep(2 ** retry)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="*")
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    for name in args.source or FILES:
        acquire(name, FILES[name])
