"""Export the catalogue plus tiny north-up thumbnails for single-selection previews."""
from __future__ import annotations

import gzip
import json

import numpy as np
from shapely import LineString

from prepare import SLOPE
from sources import CREDIT, EXPORT, ODBL, STAGE, pack, save


def put(path, encoded):
    path.parent.mkdir(exist_ok=True, parents=True)
    name = path.with_suffix(path.suffix + ".tmp")
    name.write_bytes(encoded)
    name.replace(path)


def gzip_json(value):
    # No timestamps, platform-specific header or random filenames.
    buf = gzip.compress(pack(value).encode(), compresslevel=8, mtime=0)
    return buf[:9] + bytes([255]) + buf[10:]


def select(rows, budget):
    """Pick dispersed strokes from a large network, not just the longest ones."""
    if len(rows) <= budget:
        return rows
    centres = []
    weights = []
    for row in rows:
        v = np.asarray(row[-1], dtype=np.float32).reshape(-1, 3).cumsum(axis=0)
        centres.append((v[0, :2] + v[-1, :2]) * .5)
        weights.append(max(row[4], 1) ** .8)
    centres, weights = np.array(centres), np.array(weights)
    keep = [0]
    score = np.full(len(rows), np.inf)
    for _ in range(budget - 1):
        distance = ((centres-centres[keep[-1]])**2).sum(axis=1)
        score = np.minimum(score, distance)
        score[keep] = -1
        keep.append(int(np.argmax(score * weights)))
    return [rows[i] for i in keep]


def overview(data):
    height, width = data["span"]
    scale = min(304/max(1, width), 164/max(1, height)) * .1
    out = bytearray([1])
    lines = [(4, row) for row in select(data["l"], 6)]
    lines.extend((SLOPE.get(row[2], 3), row) for row in select(data["r"], 40))
    for i, (kind, row) in enumerate(lines):
        v = np.array(row[-1], dtype=np.int32).reshape(-1, 3).cumsum(axis=0)
        xy = np.column_stack([160 + v[:, 1] * scale, 90 - v[:, 0] * scale])
        xy = np.asarray(LineString(xy).simplify(1.15, preserve_topology=False).coords)
        count = min(31, len(xy), (696-len(out)-1-5*(len(lines)-i-1))//2)
        if count < 2:
            continue
        if len(xy) > count:
            xy = xy[np.linspace(0, len(xy)-1, count).round().astype(int)]
        out.append((kind << 5) | count)
        out.extend(np.rint(xy/[1.25, .75]).clip(0, 255).astype("u1").tobytes())
    if len(out) > 700:
        raise ValueError("Thumbnail budget exceeded")
    return bytes(out)


def catalogue():
    data = json.loads((STAGE / "catalog.json").read_bytes())
    data.update(credit=CREDIT, license=ODBL)
    put(EXPORT / "catalog.bin", gzip_json(data))
    save(EXPORT / "catalog.json", data)
    save(EXPORT / "sources.json", json.loads((STAGE / "sources.json").read_bytes()))
    sizes = []
    for area in [data["featured"], *data["areas"]]:
        key = area["id"]
        preview = overview(json.loads((STAGE / "raw" / (key + ".json")).read_bytes()))
        put(EXPORT / "traces" / (key + ".bin"), preview)
        sizes.append(len(preview))
    print(f"Previews {len(sizes):,}, {sum(sizes):,} bytes, largest {max(sizes)}")


if __name__ == "__main__":
    catalogue()
