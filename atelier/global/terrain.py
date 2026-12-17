"""Pre-crop real-elevation rasters. The browser never contacts terrain providers."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from functools import lru_cache

import numpy as np
import requests
from PIL import Image
from scipy.ndimage import distance_transform_edt, map_coordinates, median_filter

from names import FEATURES
from sources import HEADERS, STAGE, WORK, save

TILES = WORK / "tiles"
MERCATOR = 40075016.68557849
TERRARIUM = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/"
COPERNICUS = "https://copernicus-dem-30m.s3.amazonaws.com/"
COP_TILE = "Copernicus_DSM_COG_10_N40_00_E115_00_DEM"
COMPOSITE = {"chongli", "genting", "wanlong"}
FEATURED = COMPOSITE.union(value[0] for value in FEATURES.values())
LOCAL = threading.local()


def details():
    catalog = json.loads((STAGE / "catalog.json").read_bytes())
    for area in [catalog["featured"], *catalog["areas"]]:
        yield area, json.loads((STAGE / "raw" / (area["id"] + ".json")).read_bytes())


def grid(data, horizon=False):
    """Centred regular grid in north/east metres. A second grid covers the skyline."""
    n, e = data["span"]
    wide = max(n, e)
    special = data["id"] in COMPOSITE
    prime = data["id"] in FEATURED
    if horizon:
        # Keep neighbouring ridgelines geo-referenced even for a small practice area.
        margin = max(10000, wide * .4) if not prime else max(13000, wide * .6)
        limit = 90 if prime else 35
    else:
        margin = max(160, min(1700, wide * .13))
        limit = 252 if special else 172 if prime else 116
    step = max(20 if special else 24, math.ceil((wide + 2 * margin) / limit))
    nn, ne = [2 * math.ceil((size * .5 + margin) / step) + 1 for size in (n, e)]
    # An 80 km multi-mountain area can span >500 m per root of the adaptive
    # mesh. Keep finer elevations for its subdivided trail cells. The regular
    # raster is still compact, and rendering does not require a larger mesh.
    density = 1
    if not horizon and step > 60:
        limit = 900 if prime else 540
        density = max(1, min(math.ceil(step/53), limit//max(nn, ne)))
        nn, ne = (nn-1)*density+1, (ne-1)*density+1
        step /= density
    # Cap remote tile use at a useful zoom for the actual grid resolution.
    equator = MERCATOR * math.cos(math.radians(data["origin"][1])) / 256
    zoom = max(6, min(12, math.ceil(math.log2(equator / step))))
    return nn, ne, step, zoom, density


def tile_fraction(data, desc):
    nn, ne, step, zoom, _ = desc
    lon, lat = data["origin"]
    mn, me = data["metres"]
    n = lat + (np.arange(nn) - nn // 2) * (step / mn)
    e = lon + (np.arange(ne) - ne // 2) * (step / me)
    # Terrarium encodes pixel centres, unlike the point registration of COP DEM.
    v = (1. - np.arcsinh(np.tan(np.radians(n))) / math.pi) * 2 ** (zoom-1) * 256 - .5
    u = (e + 180.) / 360 * 2 ** zoom * 256 - .5
    return v, u


def tile_set(data, desc):
    v, u = tile_fraction(data, desc)
    return [
        (desc[3], x, y)
        for x in range(math.floor((u[0]-1)/256), math.floor((u[-1]+1)/256)+1)
        for y in range(math.floor((v[-1]-1)/256), math.floor((v[0]+1)/256)+1)
    ]


def path(key):
    return TILES / ("-".join(str(part) for part in key) + ".png")


def session():
    if not hasattr(LOCAL, "session"):
        LOCAL.session = requests.Session()
        LOCAL.session.headers.update(HEADERS)
    return LOCAL.session


def fetch(key):
    if path(key).exists():
        return 0
    z, x, y = key
    url = f"{TERRARIUM}{z}/{x % (1 << z)}/{y}.png"
    for attempt in range(4):
        try:
            response = session().get(url, timeout=(10, 40))
            response.raise_for_status()
            with Image.open(io.BytesIO(response.content)) as image:
                if image.size != (256, 256) or image.mode not in ("RGB", "RGBA"):
                    raise ValueError(f"Unexpected terrain dimensions or encoding for {key}")
                image.verify()
            temp = path(key).with_suffix(".partial")
            temp.write_bytes(response.content)
            temp.replace(path(key))
            return len(response.content)
        except (OSError, requests.RequestException):
            if attempt == 3:
                raise
            time.sleep(min(12., 1.5 * 2**attempt))


def get_copernicus():
    """One public GLO-30 COG covers both sites, including Wanlong's western side."""
    full = WORK / (COP_TILE + ".tif")
    if full.exists():
        return full
    with session().get(f"{COPERNICUS}{COP_TILE}/{COP_TILE}.tif", stream=True, timeout=(25, 150)) as r:
        r.raise_for_status()
        tmp = full.with_suffix(".partial")
        with tmp.open("wb") as f:
            for block in r.iter_content(1 << 20):
                f.write(block)
        with Image.open(tmp) as image:
            if image.size != (3600, 3600):
                raise ValueError("Unexpected COP DEM format")
        tmp.replace(full)
    return full


def plan():
    order = {}
    size = 0
    for area, data in details():
        priority = 0 if data["id"] in COMPOSITE else 1 if data["id"] in FEATURED else 2 if area["code"] == "CN" else 3
        for horizon in [False, True]:
            desc = grid(data, horizon)
            size += desc[0]*desc[1]
            if not horizon and data["id"] in COMPOSITE:
                continue
            for key in tile_set(data, desc):
                order[key] = min(priority, order.get(key, 4))
    print("Terrain samples", f"{size:,}", "tiles", f"{len(order):,}", "missing",
          sum(not path(key).exists() for key in order))
    return sorted(order, key=lambda key:(order[key],key))


def download(keys, jobs):
    TILES.mkdir(parents=True, exist_ok=True)
    full = get_copernicus()
    print("COP DEM", full.name, full.stat().st_size)
    failed = []
    started = time.perf_counter()
    size = 0
    needed = [key for key in keys if not path(key).exists()]
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        tasks = {pool.submit(fetch, key):key for key in needed}
        for n, task in enumerate(as_completed(tasks), 1):
            try:
                size += task.result()
            except Exception as ex:
                print("Failed", tasks[task], str(ex))
                failed.append(tasks[task])
            if n in (1, 10, 50) or n % 250 == 0 or n == len(needed):
                print(n, "/", len(needed), f"{size/1048576:.1f} MiB", f"{time.perf_counter()-started:.1f}s")
    if failed:
        save(STAGE / "failed-tiles.json", failed)
        raise RuntimeError(f"{len(failed)} tiles failed, inspect failed-tiles.json and rerun.")
    # Store a local audit log, not copies of the upstream tiles, in the work directory.
    checksums = {key.name:hashlib.sha256(key.read_bytes()).hexdigest() for key in [full, *map(path, keys)]}
    save(STAGE / "tile-hashes.json", checksums)


@lru_cache(maxsize=96)
def heights(key):
    with Image.open(path(key)) as tile:
        rgb = np.asarray(tile).astype(np.float32)
    dem = rgb[:, :, 0]*256 + rgb[:, :, 1] + rgb[:, :, 2]/256 - 32768
    # Several Alpine tiles contain isolated voids reaching -20,000 m. Reject
    # impossible elevation codes before bilinear sampling can spread a spike.
    invalid = (dem < -11500) | (dem > 9000)
    if invalid.any():
        if invalid.all():
            raise ValueError(f"Tile contains no elevations: {key}")
        nearest = distance_transform_edt(invalid, return_distances=False, return_indices=True)
        dem[invalid] = dem[tuple(nearest[:, invalid])]
    z, _, y = key
    mercator_y = math.pi*(1 - 2*(y+.5)/(1 << z))
    resolution = MERCATOR / (1 << z) / 256 / math.cosh(mercator_y)
    tolerance = max(220., resolution*3.5)
    if ((np.abs(np.diff(dem, axis=0)) > tolerance).any() or
            (np.abs(np.diff(dem, axis=1)) > tolerance).any()):
        local = median_filter(dem, size=3, mode="nearest")
        spike = np.abs(dem-local) > tolerance
        dem[spike] = local[spike]
    return dem


@lru_cache(maxsize=1)
def copernicus():
    import rasterio
    with rasterio.open(WORK / (COP_TILE + ".tif")) as src:
        assert src.width == src.height == 3600 and src.crs.to_epsg() == 4326
        return src.read(1)


def sample(data, horizon=False):
    desc = grid(data, horizon)
    nn, ne, step, zoom, density = desc
    if not horizon and data["id"] in COMPOSITE:
        lon, lat = data["origin"]
        mn, me = data["metres"]
        n = lat + (np.arange(nn) - nn // 2) * step / mn
        e = lon + (np.arange(ne) - ne // 2) * step / me
        v, u = (41. - n)*3600., (e - 115.)*3600.
        if v.min() < 2 or v.max() > 3597 or u.min() < 2 or u.max() > 3597:
            raise ValueError("Both resorts must fit in the COP DEM tile")
        # A narrow window avoids pre-filtering a 3,600 x 3,600 grid per site.
        j, i = int(v.min()) - 8, int(u.min()) - 8
        dem = copernicus()[j:math.ceil(v.max())+8, i:math.ceil(u.max())+8]
        pixels = np.meshgrid(v-j, u-i, indexing="ij")
        return map_coordinates(dem, pixels, order=3), step, 0, density
    v, u = tile_fraction(data, desc)
    tiles = tile_set(data, desc)
    x0, y0 = tiles[0][1:]
    x1, y1 = tiles[-1][1:]
    image = np.empty(((y1-y0+1)*256, (x1-x0+1)*256), np.float32)
    for key in tiles:
        _, x, y = key
        j, i = 256*(y-y0), 256*(x-x0)
        image[j:j+256, i:i+256] = heights(key)
    pixels = np.meshgrid(v - y0*256, u - x0*256, indexing="ij")
    return map_coordinates(image, pixels, order=1), step, zoom, density


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="Acquire missing tiles in priority order")
    parser.add_argument("--jobs", type=int, default=3, choices=range(1, 5))
    args = parser.parse_args()
    keys = plan()
    if args.download:
        download(keys, args.jobs)
