"""Prepare a small offline selection of OSM buildings and public map landmarks.

Run in the checkout with the dependencies in requirements-villages.txt.
Only build-time downloads. A normal rebuild or a site visit never uses
external map tiles. Keep only z15 cuts near featured lift terminals.
"""

import argparse
import gzip
import json
import os
import subprocess
from functools import lru_cache
from pathlib import Path

import mercantile
import requests
from pmtiles.tile import (
    deserialize_directory,
    deserialize_header,
    find_tile,
    zxy_to_tileid,
)
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public"
CACHE = (
    Path(
        os.environ.get(
            "ISKIING_GLOBAL_WORK",
            Path(os.environ.get("OSSTACK_SCRATCH_ROOT", ROOT / "build")) / "iskiing-global-v2",
        )
    )
    / "villages"
)
DATE = "2026-12-16"
URL = "https://build.protomaps.com/20261216.pmtiles"
# One dated archive. Do not combine tile offsets from different sources.
ETAG = '"46c6e52615d5cc74440dba8d976f1d82-524"'
TOTAL = 140444880723


def stops():
    program = """
import {stories,circuits} from './src/data/stories.ts'
import {collections} from './src/data/series.ts'
import {launches} from './src/data/starts.generated.ts'
const rows=[]
for(const zone of ['JP','EU','NA','NZ'])for (const id of collections[zone]){
    if(zone==='NZ' && collections[zone].indexOf(id)>=24)continue
    const story=stories[id]
    rows.push({zone,id,title:story.name,
      lifts:[...new Set([circuits[id][1],...story.lifts,...story.cycle.filter(([i])=>i.startsWith('L')).map(([i])=>i.slice(1))])],
      paths:[...new Set([launches[id]?.[0]??circuits[id][0],circuits[id][0],...story.paths])]})
}
console.log(JSON.stringify(rows))
"""
    return json.loads(
        subprocess.check_output(
            ["node", "--import", "tsx", "--input-type=module", "-e", program], cwd=ROOT
        )
    )


def area_data(row):
    key = row["id"]
    base = (
        PUBLIC / "resorts" / key / "site.bin"
        if key.startswith("nz-")
        else PUBLIC / "global/sites" / (key + ".bin")
    )
    with gzip.open(base) as f:
        return json.load(f)


def line(record):
    north = east = 0
    data = record[8]
    for j in range(0, len(data), 3):
        north += data[j]
        east += data[j + 1]
        yield (north / 10, east / 10)


def chosen_lifts(row, data):
    lifts = {rec[0]: rec for rec in data["l"]}
    # Start with the actual show and cycle. Large pass networks have hundreds
    # of lifts, so give precedence to gondolas, then the longer chairs.
    by_size = sorted(
        lifts, key=lambda k: (lifts[k][2] in ("gondola", "cable_car"), lifts[k][3]), reverse=True
    )
    return list(dict.fromkeys(row["lifts"] + by_size))[:38]


def tiles(row):
    data = area_data(row)
    lon, lat = data["origin"]
    mn, me = data["metres"]
    wanted = set()

    def near(p, d):
        n, e = p
        wanted.update(
            mercantile.tiles(
                lon + (e - d) / me, lat + (n - d) / mn, lon + (e + d) / me, lat + (n + d) / mn, zooms=[15]
            )
        )

    selected = chosen_lifts(row, data)
    for rec in data["l"]:
        if rec[0] in selected:
            pts = list(line(rec))
            for p in [pts[0], pts[-1]]:
                near(p, 420 if rec[0] in row["lifts"] else 310)
    for rec in data["r"]:
        if rec[0] in row["paths"]:
            pts = list(line(rec))
            near(pts[0], 250)
            near(pts[-1], 250)
    return wanted


def tile_key(t):
    return zxy_to_tileid(t.z, t.x, t.y)


def local(t):
    return CACHE / "z15" / f"{t.x}-{t.y}.mvt.gz"


def fetch(wanted):
    missing = sorted((t for t in wanted if not local(t).is_file()), key=tile_key)
    if not missing:
        return
    (CACHE / "z15").mkdir(parents=True, exist_ok=True)
    (CACHE / "index").mkdir(exist_ok=True)
    with requests.Session() as session:
        session.mount(
            "https://",
            HTTPAdapter(
                max_retries=Retry(total=3, backoff_factor=2, status_forcelist=[429, 502, 503, 504])
            ),
        )
        session.headers.update(
            {"User-Agent": "iskiing.me/2.2 (https://www.iskiing.me/)", "Accept-Encoding": "identity"}
        )

        def portion(offset, size):
            assert 0 < size <= 2_000_000
            segment = f"{offset}-{offset + size - 1}"
            with session.get(
                URL, headers={"Range": "bytes=" + segment}, stream=True, timeout=(8, 35)
            ) as result:
                result.raise_for_status()
                if (
                    result.status_code != 206
                    or result.headers.get("Content-Range") != f"bytes {segment}/{TOTAL}"
                    or result.headers.get("ETag") != ETAG
                    or int(result.headers.get("Content-Length", 0)) != size
                ):
                    raise ValueError("Dated PMTiles source or HTTP range changed")
                blob = result.raw.read(size + 1)
                if len(blob) != size:
                    raise ValueError("Short tile range")
                return blob

        def block(offset, size):
            file = CACHE / "index" / f"{offset}-{size}"
            if not file.is_file():
                file.write_bytes(portion(offset, size))
            return file.read_bytes()

        h = deserialize_header(block(0, 16384)[:127])

        @lru_cache(maxsize=6)
        def directory(start, length):
            return deserialize_directory(block(start, length))

        def locate(t):
            n = tile_key(t)
            page = directory(h["root_offset"], h["root_length"])
            for _ in range(4):
                entry = find_tile(page, n)
                if not entry:
                    break
                if entry.run_length:
                    return h["tile_data_offset"] + entry.offset, entry.length, t
                page = directory(h["leaf_directory_offset"] + entry.offset, entry.length)
            raise KeyError(t)

        # Adjacent z15 tiles are contiguous in Hilbert order. Retrieve them in
        # batches, retaining selected cuts only. Downloads are resumable.
        groups = []
        for a, n, t in sorted(map(locate, missing)):
            if not groups or a > groups[-1][1] + 36000 or a + n > groups[-1][0] + 950000:
                groups.append([a, a + n, []])
            group = groups[-1]
            group[1] = max(group[1], a + n)
            group[2].append((a, n, t))
        print(
            len(missing),
            "tiles;",
            len(groups),
            "ranges;",
            sum(b - a for a, b, _ in groups),
            "bytes",
            flush=True,
        )
        for i, (lo, hi, items) in enumerate(groups, 1):
            chunk = portion(lo, hi - lo)
            for a, n, t in items:
                blob = chunk[a - lo : a - lo + n]
                gzip.decompress(blob)
                local(t).write_bytes(blob)
            if i % 20 == 0 or i == len(groups):
                print(i, "of", len(groups), "ranges cached", flush=True)


# No address or account fields, phone numbers, opening times or reviews.
# Restrict input to named public venues / landmarks and exterior geometry.
TAGS = {
    "restaurant": "餐厅",
    "fast_food": "快餐",
    "cafe": "咖啡馆",
    "alpine_hut": "山屋",
    "hotel": "酒店",
    "ski_school": "滑雪学校",
    "ski_rental": "雪具租赁",
    "ski": "雪具店",
    "ticket": "票务",
    "visitor_centre": "游客中心",
    "peak": "山峰",
    "viewpoint": "观景点",
    "museum": "博物馆",
    "public_bath": "公共浴场",
    "bus_station": "巴士站",
    "bar": "酒吧",
    "pub": "酒吧",
    "wilderness_hut": "山屋",
    "hostel": "旅舍",
    "winter_sports": "雪场标注",
    "sports_centre": "雪场标注",
    "rental": "租赁",
    "parking": "停车区",
}


def label(value):
    import unicodedata

    value = unicodedata.normalize("NFC", " ".join(str(value or "").split()))
    if (
        not any(c.isalpha() for c in value)
        or not 1 < len(value) <= 62
        or "<" in value
        or ">" in value
        or "://" in value
    ):
        return ""
    if any(unicodedata.category(c).startswith("C") for c in value):
        return ""
    return value.replace(";", " · ")


def data_id(number):
    # Protomaps FeatureId.java: the element type is above the low 44 bits.
    kind = {1: "node", 2: "way", 3: "relation"}.get(number >> 44)
    key = number & ((1 << 44) - 1)
    if kind and key:
        return f"{kind}/{key}"


def read_objects(wanted):
    from math import atan, degrees, pi, sinh

    import mapbox_vector_tile

    venues, outlines = {}, {}
    for tile in sorted(wanted):
        raw = gzip.decompress(local(tile).read_bytes())
        layers = mapbox_vector_tile.decode(raw, default_options={"y_coord_down": True})
        for name in ("pois", "buildings"):
            if name not in layers:
                continue
            layer = layers[name]
            size = layer["extent"]
            assert size == 4096 and tile.z == 15

            def geo(p, tile=tile, size=size):
                x = (tile.x + p[0] / size) / (1 << tile.z)
                y = (tile.y + p[1] / size) / (1 << tile.z)
                return [round(x * 360 - 180, 7), round(degrees(atan(sinh(pi * (1 - 2 * y)))), 7)]

            for feature in layer["features"]:
                ref = data_id(feature["id"])
                if not ref:
                    continue
                prop = feature["properties"]
                tag = prop.get("kind", "")
                shape = feature["geometry"]
                if name == "pois":
                    if shape["type"] != "Point" or tag not in TAGS:
                        continue
                    x, y = shape["coordinates"]
                    if not (0 <= x < size and 0 <= y < size):
                        continue
                    original = label(prop.get("name"))
                    if not original:
                        continue
                    title = label(prop.get("name:zh-Hans")) or label(prop.get("name:zh")) or original
                    alias = [
                        v
                        for v in dict.fromkeys([original, label(prop.get("name:en"))])
                        if v and v != title
                    ]
                    venues[ref] = [ref, title, " · ".join(alias), TAGS[tag], *geo([x, y])]
                elif tag == "building" and shape["type"] == "Polygon" and len(shape["coordinates"]) == 1:
                    ring = shape["coordinates"][0]
                    # Drop clipped polygons and parts. The z15 buffer usually
                    # supplies a complete ring on the adjacent tile.
                    if not (4 <= len(ring) <= 92 and ring[0] == ring[-1]) or any(
                        min(p) <= -64 or max(p) >= size + 64 for p in ring
                    ):
                        continue
                    outlines[ref] = ([geo(p) for p in ring], prop.get("height"))
    return venues, outlines


def choose(row):
    from math import sqrt

    import shapely as sh

    data = area_data(row)
    lon, lat = data["origin"]
    mn, me = data["metres"]
    pitch, _, _, rows, cols = data["near"][:5]
    xn, ze = pitch * (rows - 1) * 0.5 - 5, pitch * (cols - 1) * 0.5 - 5

    def project(a, b):
        return ((b - lat) * mn, (a - lon) * me)

    bounds = sh.box(-xn, -ze, xn, ze)
    anchors = []
    for rec in data["l"]:
        pts = list(line(rec))
        for i, pos in enumerate([pts[0], pts[-1]]):
            anchors.append((rec[0], i, sh.Point(pos)))
    points = sh.STRtree([p[2] for p in anchors])

    def nearest(geom):
        key, at, terminal = anchors[points.nearest(geom)]
        dist = geom.distance(terminal)
        return key, at, dist

    venues, outlines = read_objects(tiles(row))
    # Retain independently sourced editorial records in the guide. Do not
    # publish a second pin with a variant name for the same venue.
    exclude = {
        "niseko": {"nest813", "powderhood", "kingbell"},
        "whistler": {"roundhouselodge", "rendezvous", "rendezvouslodge"},
        "vail": {"eaglesnest", "eaglesnestmarketplace", "the10th", "midvail"},
        "cardrona": {"captainscafe", "captainspizzeria", "vistabar", "thelounge"},
    }
    candidates = []
    for ref, v in venues.items():
        point = sh.Point(project(v[4], v[5]))
        k, at, distance = nearest(point)
        if distance > (380 if v[3] in ("山峰", "雪场标注") else 300) or not bounds.contains(point):
            continue
        tag = v[3]
        if tag == "雪场标注" and row["zone"] != "NZ" and row["id"] != "w937101624":
            continue
        if tag == "雪场标注" and not any(
            s in v[1].lower() for s in ("ski", "snow", "雪", "スノー", "スキー")
        ):
            continue
        if tag in ("停车区", "租赁") and row["zone"] != "NZ":
            continue
        if data["indoor"] and tag != "雪场标注":
            continue
        priority = distance * 0.31 + (0 if k in row["lifts"] else 14)
        priority += (
            72
            if tag in ("雪场标注", "停车区")
            else 40
            if tag in ("酒店", "酒吧")
            else 17
            if tag in ("山峰", "巴士站")
            else 0
        )
        candidates.append((priority, ref, k, at, v, round(distance)))
    selected = []
    by_line, by_kind, names = {}, {}, set()
    while candidates and len(selected) < 24:
        # Balance choices across lifts and categories before filling repeats.
        pick = min(
            candidates,
            key=lambda item: (
                item[0] + by_line.get((item[2], item[3]), 0) * 22 + by_kind.get(item[4][3], 0) * 14,
                item[1],
            ),
        )
        candidates.remove(pick)
        priority, ref, k, at, v, metres = pick
        word = "".join(c for c in v[1].casefold() if c.isalnum())
        if word in exclude.get(row["id"], set()) or not word or word in names:
            continue
        limits = {"酒店": 6, "酒吧": 3, "雪场标注": 1, "停车区": 2}
        if by_kind.get(v[3], 0) >= limits.get(v[3], 24):
            continue
        names.add(word)
        # Use the centreline endpoint. The animated cable follows the
        # outside of the sheave and can be offset by several metres.
        selected.append(v + ["L" + k, at, metres])
        by_line[(k, at)] = by_line.get((k, at), 0) + 1
        by_kind[v[3]] = by_kind.get(v[3], 0) + 1

    features = []
    if not data["indoor"]:
        # Use actual piste centre lines and station ends as exclusion zones.
        slopes = sh.STRtree([sh.LineString(list(line(rec))) for rec in data["r"]])
        ropes = sh.STRtree([sh.LineString(list(line(rec))) for rec in data["l"]])
        poi = sh.STRtree([sh.Point(project(p[4], p[5])) for p in selected])
        blocks = []
        for ref, (geo, height) in outlines.items():
            poly = sh.Polygon([project(*p) for p in geo])
            if (
                not poly.is_valid
                or not 48 < poly.area < 18000
                or poly.length > 780
                or not bounds.contains(poly)
            ):
                continue
            if poly.area / poly.envelope.area < 0.22 or poly.minimum_clearance < 0.12:
                continue
            key, at, d = nearest(poly.centroid)
            if (
                d > 285
                or len(slopes.query(poly, predicate="dwithin", distance=20))
                or len(ropes.query(poly, predicate="dwithin", distance=14))
            ):
                continue
            if len(points.query(poly, predicate="dwithin", distance=19)):
                continue
            occupied = len(poi.query(poly, predicate="dwithin", distance=2))
            score = (
                d
                - (80 if key in row["lifts"] else 0)
                - min(60, sqrt(poly.area))
                - (135 if occupied else 0)
            )
            blocks.append((score, ref, key, at, poly, geo, height))
        budget = 500
        used, cores = {}, []
        while blocks and len(features) < 52 and budget >= 4:
            item = min(blocks, key=lambda a: (a[0] + used.get((a[2], a[3]), 0) * 20, a[1]))
            blocks.remove(item)
            score, ref, key, at, poly, geo, height = item
            if len(geo) > budget or any(
                block.intersection(poly).area > 1 for block in cores if block.intersects(poly)
            ):
                continue
            props = {"area": row["id"], "building": "yes"}
            if isinstance(height, (int, float)) and 3 <= height <= 42:
                props["levels"] = max(1, round(height / 3.7))
            features.append(
                {
                    "type": "Feature",
                    "id": ref,
                    "properties": props,
                    "geometry": {"type": "Polygon", "coordinates": [geo]},
                }
            )
            cores.append(poly)
            budget -= len(geo)
            used[key, at] = used.get((key, at), 0) + 1
    return {
        "type": "FeatureCollection",
        "attribution": "© OpenStreetMap contributors",
        "source": "https://www.openstreetmap.org/copyright",
        "via": "https://docs.protomaps.com/basemaps/downloads",
        "license": "https://opendatacommons.org/licenses/odbl/1-0/",
        "snapshot": DATE,
        "features": features,
        "places": selected,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="retrieve missing z15 cuts only")
    parser.add_argument("--out", type=Path, default=PUBLIC / "lodge")
    parser.add_argument("--only", help="comma-separated station IDs")
    args = parser.parse_args()
    rows = stops()
    if args.only:
        rows = [r for r in rows if r["id"] in args.only.split(",")]
    assert rows
    if args.download:
        fetch(set().union(*(tiles(r) for r in rows)))
    args.out.mkdir(parents=True, exist_ok=True)
    for r in rows:
        doc = choose(r)
        n, m = len(doc["features"]), len(doc["places"])
        print(r["zone"], r["id"], n, m, r["title"], flush=True)
        if not m:
            raise ValueError(r["id"] + " has no public map entries. Review selection.")
        blob = json.dumps(doc, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        (args.out / (r["id"] + ".json")).write_text(blob + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
