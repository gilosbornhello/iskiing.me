"""Convert an extracted iskiing.me open-slopes archive to WGS84 GeoJSON.

Usage: python3 decode.py --site chongli > chongli.geojson
       python3 decode.py --all > all.geojson
Only Python's standard library is used. All physical areas include shared
segments. The synthetic combined view 'chongli' is excluded from --all.
"""
import argparse
import json
import sys
from pathlib import Path


def features(site):
    lon, lat = site["origin"]
    mn, me = site["metres"]
    for key in ["r", "l"]:
        for ref, name, kind, length, ground, misc, area, refs, trace in site[key]:
            xyz = []
            north = east = height = 0
            for i in range(0, len(trace), 3):
                north += trace[i]
                east += trace[i+1]
                height += trace[i+2]
                xyz.append([round(lon+east/(10*me), 7), round(lat+north/(10*mn), 7), height/10])
            props = {
                "area": area or site["id"], "id": ref, "name": name,
                "layer": "runs" if key == "r" else "lifts",
                "lengthM": length, "groundM": ground, "sources": refs,
            }
            if key == "r":
                props.update(difficulty=kind, lit=misc)
            else:
                props.update(liftType=kind, occupancy=misc[0], seconds=misc[1], bubble=bool(misc[2]))
            yield {"type": "Feature", "properties": props,
                   "geometry": {"type": "LineString", "coordinates": xyz}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    selector = parser.add_mutually_exclusive_group(required=True)
    selector.add_argument("--all", action="store_true")
    selector.add_argument("--site", help="An area ID from catalog.json")
    parser.add_argument("--directory", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    meta = json.loads((args.directory / "sources.json").read_bytes())
    catalog = json.loads((args.directory / "catalog.json").read_bytes())
    combined = catalog["featured"]["id"]
    if args.site and args.site != combined and not any(a["id"] == args.site for a in catalog["areas"]):
        parser.error("Unknown area ID")
    sys.stdout.reconfigure(encoding="utf-8")
    header = {"type": "FeatureCollection", "license": meta["license"], "credit": meta["credit"], "date": meta["date"]}
    print(json.dumps(header, ensure_ascii=False)[:-1]+',"features":[')
    sep = ""
    with (args.directory / "sites.ndjson").open(encoding="utf-8") as f:
        for line in f:
            site = json.loads(line)
            if (args.all and site["id"] == combined) or (args.site and site["id"] != args.site):
                continue
            for obj in features(site):
                print(sep+json.dumps(obj, separators=(",", ":"), ensure_ascii=False))
                sep = ","
            if args.site:
                break
    print("]}")
