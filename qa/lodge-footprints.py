"""Extract the small set of resort buildings from a local OSM JSON export.

Usage: python3 qa/lodge-footprints.py map.json YYYY-MM-DD
The exporter never requests data and does not retain editor metadata.
"""
from datetime import date
import json
from pathlib import Path
import sys


def extract(source, snapshot):
    elements = json.loads(Path(source).read_text())["elements"]
    nodes = {n["id"]: [n["lon"], n["lat"]] for n in elements if n["type"] == "node"}
    footprints = []
    for way in elements:
        tags = way.get("tags", {})
        if way["type"] != "way" or not tags.get("building") or tags.get("aerialway"):
            continue
        if way["nodes"][0] != way["nodes"][-1] or len(way["nodes"]) < 4:
            continue
        points = [nodes[n] for n in way["nodes"]]
        lon = sum(p[0] for p in points[:-1]) / (len(points) - 1)
        lat = sum(p[1] for p in points[:-1]) / (len(points) - 1)
        if 115.387 < lon < 115.401 and 40.967 < lat < 40.9718:
            area = "wanlong"
        elif way["id"] in {1153883029, 1153883030}:
            area = "wanlong"
        elif way["id"] == 1153883028:
            area = "genting"
        elif (115.419 < lon < 115.434 and 40.934 < lat < 40.958
              and tags["building"] in {"apartments", "hotel"}):
            area = "genting"
        else:
            continue
        # Use the GeoJSON exterior ring convention. Keep source precision and
        # close every ring, including ways crossing the source bounding box.
        winding = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(points, points[1:]))
        if winding < 0:
            points.reverse()
        attrs = {k: tags[k] for k in ("name", "building") if k in tags}
        attrs["area"] = area
        footprints.append({
            "type": "Feature", "id": "way/" + str(way["id"]),
            "properties": attrs, "geometry": {"type": "Polygon", "coordinates": [points]},
        })
    return {
        "type": "FeatureCollection",
        "attribution": "© OpenStreetMap contributors",
        "source": "https://www.openstreetmap.org/copyright",
        "license": "https://opendatacommons.org/licenses/odbl/1-0/",
        "snapshot": date.fromisoformat(snapshot).isoformat(),
        "features": sorted(footprints, key=lambda f: f["id"]),
    }


if __name__ == "__main__":
    records = extract(sys.argv[1], sys.argv[2])
    path = Path("public/lodge/chongli.json")
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(records, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(len(records["features"]), "OSM polygons", path)
