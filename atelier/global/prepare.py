"""Turn the daily GeoJSON stream into area-local metre geometry and a compact catalogue."""
from __future__ import annotations

import hashlib
import itertools
import json
import math
import re
from collections import Counter, defaultdict

from names import FEATURES, clean, labels, short_ref
from sources import STAGE, features, save, verify

CHONGLI = ("wanlong", "genting")
SLOPE = {"novice": 0, "easy": 0, "intermediate": 1, "advanced": 2, "expert": 2, "extreme": 2, "freeride": 2}
UPHILL = {
    "gondola": "吊厢", "mixed_lift": "混合索道", "chair_lift": "吊椅", "magic_carpet": "魔毯",
    "cable_car": "往复式缆车", "funicular": "缆索铁路", "railway": "铁路", "rope_tow": "绳牵",
    "drag_lift": "拖牵", "platter": "盘式拖牵", "t-bar": "T 杆拖牵", "j-bar": "J 杆拖牵",
}
INDOOR = {"qianhai", "guangzhou", "r11612375", "w1359293649", "w1359796499", "w339468206"}
RUN_REFS = re.compile(r"^(\d{1,4}[a-zA-Z]?)\s*")
RESERVED = {"SS", "SX", "SBX", "AE", "PGS", "MO", "HP", "ZP"}


def metres(latitude: float):
    """First-order WGS84 local tangent coordinates. x = north, z = east."""
    phi = math.radians(latitude)
    a, e2 = 6378137, 6.6943799901413165e-3
    w = math.sqrt(1 - e2 * math.sin(phi) ** 2)
    return [
        round(math.pi / 180 * a * (1 - e2) / w ** 3, 5),
        round(math.pi / 180 * a * math.cos(phi) / w, 5),
    ]


def unique(s, keys):
    base, n = s, 1
    while s in keys:
        n += 1
        s = f"{base}-{n}"
    keys.add(s)
    return s


def numeric(ref: str):
    return ref.zfill(2) if ref.isdecimal() else ref.upper()


def title(props, owner, lift, ix):
    raw = clean(props.get("name"))
    ref = clean(props.get("ref"))
    name = raw.split(",")[0].strip()
    if owner in CHONGLI:
        if lift:
            prefix = "W" if owner == "wanlong" else "Y"
            number = re.match(r"([一二三四五六七八九]|\d+)索", name)
            if number:
                n = number[1]
                if not n.isdecimal():
                    n = "〇一二三四五六七八九".index(n)
                ref = f"{prefix}{n}"
            else:
                ref = prefix + ("M" if props["liftType"] == "magic_carpet" else "X")
            name = ("万龙 · " if prefix == "W" else "云顶 · ") + (name or UPHILL[props["liftType"]])
        else:
            m = RUN_REFS.match(name)
            if m:
                ref = numeric(m[1])
                name = name[m.end():].strip()
            elif "翠菊花" in name:
                ref = "YW"
            elif "山丹丹" in name:
                ref = "WY"
    elif owner == "qianhai":
        name = {"Advanced": "高级道", "Intermediate": "中级道", "Easy": "初级道"}.get(name, name)
    if lift:
        return (ref if owner in CHONGLI else str(ix)), name or ref or f"{UPHILL.get(props['liftType'], '上山线')} {ix}"
    # Public route keys double as serialized URL tokens and determine the legacy
    # skier's rig. Keep them ASCII, length >= 2 and never trigger Olympic motion.
    ref = numeric(ref)
    if ref in RESERVED or not re.fullmatch("[A-KM-Z0-9][0-9A-Z]{1,5}", ref):
        ref = f"R{ix:02d}"
    return ref, name or "未命名雪道"


def extract():
    items = {
        props["id"]: props
        for props, geo in features("ski_areas")
        if props["status"] == "operating" and "downhill" in props["activities"]
    }
    buckets = defaultdict(lambda: [[], []])
    report = Counter()
    for kind in ("runs", "lifts"):
        lift = kind == "lifts"
        for p, g in features(kind):
            if not lift and "downhill" not in p["uses"]:
                continue
            if g["type"] != "LineString" or p["status"] != "operating":
                continue
            report[kind + "Raw"] += 1
            sites = [s["properties"]["id"] for s in p["skiAreas"] if s["properties"]["id"] in items]
            if not sites:
                report[kind + "Unassociated"] += 1
                continue
            coords = g["coordinates"]
            if len(coords) < 2 or any(len(c) != 3 or not all(map(math.isfinite, c)) for c in coords):
                report[kind + "Invalid"] += 1
                continue
            if len(coords) <= 6:
                mn, me = metres(coords[0][1])
                if sum(math.hypot((b[0]-a[0])*me, (b[1]-a[1])*mn) for a, b in itertools.pairwise(coords)) < 3.0:
                    report[kind + "Short"] += 1
                    continue
            # Use high-to-low for downhill and low-to-high for uplift. Flat indoor
            # lines keep OSM ordering, with simulated slopes labelled separately.
            if ((coords[0][2] < coords[-1][2] and not lift) or (coords[0][2] > coords[-1][2] and lift)):
                coords.reverse()
            meta = {k: p[k] for k in ("id", "ref", "name", "lit", "difficulty", "liftType", "occupancy", "bubble", "duration") if p.get(k) is not None}
            meta["sources"] = [short_ref(source) for source in p["sources"]]
            for sid in sites:
                buckets[sid][int(lift)].append((meta, coords))
    return items, buckets, report


def area_file(label, group, source_keys):
    each = list(itertools.chain.from_iterable(group))
    xs = [pt[0] for _, coords, _ in each for pt in coords]
    ys = [pt[1] for _, coords, _ in each for pt in coords]
    if max(xs)-min(xs) > 180 or max(ys)-min(ys) > 3:
        raise ValueError(f"Unreasonable bounds for {label['id']}: check data")
    lon = round((min(xs) + max(xs)) / 2, 7)
    lat = round((min(ys) + max(ys)) / 2, 7)
    mn, me = metres(lat)
    data = {
        "v": 1, "id": label["id"], "sources": source_keys,
        "origin": [lon, lat], "metres": [mn, me],
        "span": [math.ceil((max(ys) - min(ys)) * mn), math.ceil((max(xs) - min(xs)) * me)],
    }
    altitudes = []
    lengths = []
    grades = [0] * 4
    lit = 0
    for lift, geoms in enumerate(group):
        rows = []
        for p, coords, owner in geoms:
            compact = []
            prev = [0, 0, 0]
            distance = ground = 0.0
            for lng, phi, height in coords:
                pos = [round((phi - lat) * mn * 10), round((lng - lon) * me * 10), round(height * 10)]
                dx, dz, dy = (pos[i] - prev[i] for i in range(3))
                if compact:
                    if not dx and not dz:
                        continue
                    distance += math.hypot(dx, dz, dy) * .1
                    ground += math.hypot(dx, dz) * .1
                compact.extend((dx, dz, dy))
                prev = pos
                altitudes.append(height)
            if len(compact) < 6 or ground <= 0:
                raise ValueError(f"Degenerate path {p['id']}")
            rows.append((p, compact, owner, distance, ground))
        rows.sort(key=lambda row: (-row[3], row[0]["id"]))
        records, keys = [], set()
        for j, (p, trace, owner, distance, ground) in enumerate(rows):
            ref, name = title(p, owner, lift, j + 1)
            key = unique(ref, keys)
            shared = owner if len(source_keys) > 1 else ""
            if lift:
                kind = p["liftType"]
                meta = [p.get("occupancy"), p.get("duration"), int(bool(p.get("bubble")))]
            else:
                kind = p.get("difficulty") or "unknown"
                grades[SLOPE.get(kind, 3)] += 1
                lengths.append(distance)
                meta = p.get("lit")
                lit += int(bool(meta))
            records.append([key, name, kind, round(distance, 1), round(ground, 1),
                            meta, shared, p["sources"], trace])
        data["l" if lift else "r"] = records
    high = round(max(altitudes))
    low = round(min(altitudes))
    label.update(
        lat=lat, lon=lon, runs=len(data["r"]), lifts=len(data["l"]), km=round(sum(lengths)/1000, 2),
        low=low, top=high, drop=high-low, grades=grades, lit=lit, dem=True,
        longest=round(max(row[4] for row in data["r"])), indoor=label["id"] in INDOOR,
    )
    data["indoor"] = label["indoor"]
    save(STAGE / "raw" / (label["id"] + ".json"), data)


def prepare():
    meta = verify()
    items, buckets, report = extract()
    names, all_runs, all_lifts = {}, set(), set()
    combo = [[], []]
    combo_keys = {}
    for sid, (runs, lifts) in buckets.items():
        if not runs:
            report["liftsNoRun"] += len(lifts)
            continue
        site = items[sid]
        # Some generated areas have no upstream object. Shared relations may be
        # their first run, so fingerprint the full set of way/relation IDs.
        refs = sorted({key for p, _ in runs for key in p["sources"]})
        reference = hashlib.sha256(",".join(refs).encode()).hexdigest()[:12] if refs else sid[:14]
        label = labels(site, reference)
        slug = label["id"]
        if slug in names or slug in ("yunding", "chongli") or not re.fullmatch("[a-z0-9-]+", slug):
            raise ValueError(f"Duplicate or invalid ID {slug} for {site['name']}")
        names[slug] = label
        all_runs.update(p["id"] for p, _ in runs)
        all_lifts.update(p["id"] for p, _ in lifts)
        group = [[(p, coords, slug) for p, coords in items] for items in [runs, lifts]]
        source_keys = {slug: [short_ref(ref) for ref in site["sources"]]}
        area_file(label, group, source_keys)
        if slug in CHONGLI:
            for k, traces in enumerate(group):
                combo[k].extend(traces)
            combo_keys.update(source_keys)
    if set(CHONGLI) != combo_keys.keys():
        raise ValueError("Re-check the Wanlong and Genting area identifiers")
    featured = {
        "id": "chongli", "name": "万龙 × 密苑云顶", "local": "Wanlong × Genting",
        "country": "中国", "code": "CN", "region": "河北", "city": "张家口 · 崇礼", "named": True,
        "aliases": ["云龙通", "Chongli", "Yunding", "云顶滑雪公园", "万龙度假天堂"],
    }
    area_file(featured, combo, combo_keys)
    areas = sorted(names.values(), key=lambda a: (-a["km"], a["id"]))
    report.update({
        "runs": len(all_runs), "lifts": len(all_lifts), "areas": len(areas),
        "named": sum(a["named"] for a in areas),
        "countries": len(set(a["code"] for a in areas)),
        "runAssignments": sum(a["runs"] for a in areas), "liftAssignments": sum(a["lifts"] for a in areas),
        "china": sum(a["code"] == "CN" for a in areas),
    })
    print(json.dumps(dict(report), indent=2, ensure_ascii=False))
    print("Chongli", featured)
    missing = [feature[0] for feature in FEATURES.values() if feature[0] not in names]
    if missing:
        print("Curated sites absent from snapshot:", missing)
    save(STAGE / "catalog.json", {
        "v": 1, "date": meta["date"], "countries": report["countries"], "runs": report["runs"],
        "lifts": report["lifts"], "areas": areas, "featured": featured,
    })
    save(STAGE / "sources.json", {**meta, "included": dict(report)})


if __name__ == "__main__":
    prepare()
