"""Write immutable, self-contained per-area packages. No network requests here."""
from __future__ import annotations

import argparse
import json
from collections import Counter

import numpy as np

from catalogue import gzip_json, put
from sources import CREDIT, EXPORT, ODBL, STAGE
from terrain import FEATURED, grid, sample


def encode(dem, step, zoom, density, horizon=False):
    # Terrarium also contains seafloor bathymetry near coastal mountains.
    if not np.isfinite(dem).all() or dem.min() < -11500 or dem.max() > 9000:
        raise ValueError(f"Corrupt height grid {dem.min()}..{dem.max()}")
    # Integer quarter-metres around the runs. Skyline values need only whole metres.
    unit = 1 if horizon else 4
    values = np.rint(dem * unit).astype(np.int32)
    values[:, 1:] -= values[:, :-1]
    values[1:, :] -= values[:-1, :]
    record = [step, zoom, unit, dem.shape[0], dem.shape[1], values.ravel().tolist()]
    return record + [density] if density > 1 else record


def package(area, date):
    slug = area["id"]
    site = json.loads((STAGE / "raw" / (slug + ".json")).read_bytes())
    site.update({
        "area": area,
        "date": date,
        "credit": CREDIT,
        "license": ODBL,
        "terrainCredit": "/global/credits.html#terrain",
        "near": encode(*sample(site)),
        "far": encode(*sample(site, horizon=True), horizon=True),
    })
    return gzip_json(site)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--featured", action="store_true")
    parser.add_argument("--site", action="append", default=[], help="Only export the given IDs")
    parser.add_argument("--available", action="store_true", help="Skip pending terrain tiles during development")
    parser.add_argument("--missing", action="store_true")
    parser.add_argument("--dense", action="store_true", help="Only export large interlinked areas")
    args = parser.parse_args()
    catalog = json.loads((STAGE / "catalog.json").read_bytes())
    sizes = Counter()
    waiting = 0
    for area in [catalog["featured"], *catalog["areas"]]:
        key = area["id"]
        target = EXPORT / "sites" / (key + ".bin")
        if args.featured and key not in FEATURED:
            continue
        if args.site and key not in args.site:
            continue
        if args.missing and target.exists():
            continue
        if args.dense and grid(json.loads((STAGE / "raw" / (key + ".json")).read_bytes()))[-1] == 1:
            continue
        try:
            data = package(area, catalog["date"])
        except FileNotFoundError:
            if not args.available:
                raise
            waiting += 1
            continue
        except Exception:
            print("During export:", key)
            raise
        sizes[key] = len(data)
        put(target, data)
        if len(sizes) % 500 == 0:
            print(f"{len(sizes):,} sites, {sum(sizes.values()):,} bytes")
    print("Largest packages", sizes.most_common(5))
    print(f"Exported {len(sizes):,} sites, {sum(sizes.values())/1048576:.1f} MiB")
    if waiting:
        print(f"Waiting for source tiles in {waiting:,} sites")


if __name__ == "__main__":
    main()
