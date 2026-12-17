"""Read an OpenSkiData snapshot once. Never use upstream vector tiles in the app."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_WORK = Path(os.environ.get("OSSTACK_SCRATCH_ROOT", ROOT / "build")) / "iskiing-global-v2"
WORK = Path(os.environ.get("ISKIING_GLOBAL_WORK", DEFAULT_WORK))
STAGE = WORK / "stage"
EXPORT = Path(os.environ.get("ISKIING_GLOBAL_OUTPUT", ROOT / "public/global"))
HOST = "https://tiles.openskimap.org/"
ODBL = "https://opendatacommons.org/licenses/odbl/1-0/"
CREDIT = ("Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors "
          "(ODbL), Skimap.org, Who's On First, © Mapterhorn")
HEADERS = {"User-Agent": "iskiing.me/1.0 (https://iskiing.me)"}
NAMES = {"ski_areas": "skiAreas", "runs": "runs", "lifts": "lifts", "spots": "spots"}


def pack(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def save(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(pack(value) + "\n", encoding="utf-8")
    temp.replace(path)


def acquire():
    """Idempotent. Partial downloads fail closed to prevent automatic retries."""
    WORK.mkdir(parents=True, exist_ok=True)
    stamp = WORK / "requested"
    metadata = WORK / "metadata.json"
    if metadata.exists() and all((WORK / f"{name}.geojson").exists() for name in NAMES):
        return verify()
    if stamp.exists() and time.time() - stamp.stat().st_mtime < 86400:
        raise RuntimeError(f"Upstream allows one download per day. Inspect {WORK} and reuse the snapshot.")
    stamp.touch()
    with requests.Session() as session:
        session.headers.update(HEADERS)
        result = session.get(HOST + "metadata.json", timeout=(20, 60))
        result.raise_for_status()
        meta = result.json()
        if not str(meta.get("formatVersion", "")).startswith("16."):
            raise ValueError("Unexpected schema. Review https://openskidata.org/#schema before updating.")
        save(metadata, meta)
        for name, key in NAMES.items():
            target = WORK / f"{name}.geojson"
            size = meta["files"]["geojson"][key]
            if target.exists() and target.stat().st_size == size:
                continue
            temp = target.with_suffix(".partial")
            with session.get(HOST + "geojson/" + target.name, stream=True, timeout=(20, 120)) as response:
                response.raise_for_status()
                with temp.open("wb") as out:
                    for part in response.iter_content(1 << 20):
                        out.write(part)
            if temp.stat().st_size != size:
                raise ValueError(f"Snapshot changed or incomplete {target.name}. Keep partial and inspect manually.")
            temp.replace(target)
    return verify()


def verify():
    with (WORK / "metadata.json").open() as f:
        meta = json.load(f)
    checksums = {}
    for name, key in NAMES.items():
        path = WORK / f"{name}.geojson"
        if path.stat().st_size != meta["files"]["geojson"][key]:
            raise ValueError(f"Unexpected source size for {path}")
        with path.open("rb") as src:
            checksums[name] = hashlib.file_digest(src, "sha256").hexdigest()
    return {
        "date": meta["source"]["openStreetMap"]["dataTimestamp"][:10],
        "finished": meta["run"]["finishedAt"],
        "schema": meta["formatVersion"],
        "counts": meta["counts"],
        "source": "https://openskidata.org/",
        "sha256": checksums,
        "credit": CREDIT,
        "license": ODBL,
    }


def features(name: str):
    """The official 16.x GeoJSON has one complete feature per line. Reject changes."""
    count = 0
    with (WORK / f"{name}.geojson").open("rb") as stream:
        for line in stream:
            line = line.strip()
            if line.startswith(b'{"geometry"'):
                feature = json.loads(line.rstrip(b","))
                count += 1
                yield feature["properties"], feature["geometry"]
    expected = json.loads((WORK / "metadata.json").read_text())["counts"][NAMES[name]]
    if isinstance(expected, dict):
        expected = expected["total"]
    if count != expected:
        raise ValueError(f"Unexpected {name} count {count:,} != {expected:,}. Check snapshot or formatting.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="Download GeoJSON if source cache is empty.")
    args = parser.parse_args()
    print(json.dumps(acquire() if args.download else verify(), indent=2, ensure_ascii=False))
