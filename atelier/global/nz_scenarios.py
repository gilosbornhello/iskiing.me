"""Build the nine NZ scenarios which lack downhill LineStrings in the snapshot.

These are game designs. Never feed them into OpenSkiData counts, public trails,
navigation or trip planning. Run after sources.py and prepare.py, from this repo.
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates

from catalogue import put, gzip_json, overview
from names import short_ref
from pack import package
from prepare import area_file, metres
from sources import ROOT, STAGE, WORK, save
from terrain import fetch, grid, sample, tile_set, path

# Representative areas of mountain ranges, not a survey or a flight plan.
CENTRES = {
    'aoraki': (170.40046, -43.53476),        # upper Murchison basin
    'ben-ohau': (170.0195, -43.9197),
    'tasman': (170.328, -43.519),
    'harris': (168.83155, -44.58422),
    'richardson': (168.49243, -44.87878),
    'arrowsmith': (170.9772, -43.3571),
}

# Individual art-directed start and finish points in each 28 m design grid.
# Chosen on long descending faces. No real operator's drop or recovery points.
FACES = {
    'aoraki': ((212.9, 139.5), (60.2, 124.7), '库克山 · 默奇森', 'Aoraki · Murchison', '坎特伯雷', '冰川长坡'),
    'ben-ohau': ((151.1, 184.6), (68.3, 74.4), '本奥豪山脉', 'Ben Ohau Range', '坎特伯雷', '西南山肩'),
    'tasman': ((249.5, 214.6), (161.2, 92.8), '塔斯曼冰川', 'Tasman Glacier', '坎特伯雷', '冰原斜线'),
    'harris': ((171., 167.8), (107., 55.1), '哈里斯山脉', 'Harris Mountains', '奥塔哥', '黑峰雪面'),
    'richardson': ((182.2, 147.5), (190.2, 37.6), '南湖 · 理查森', 'Southern Lakes · Richardson', '奥塔哥', '西向山谷'),
    'arrowsmith': ((125., 102.9), (73.3, 36.6), '梅思文 · 阿罗史密斯', 'Methven · Arrowsmith Range', '坎特伯雷', '冰斗长弧'),
}
CLUB = {
    'hanmer': ('Hanmer Springs Ski Area', '汉默温泉', '坎特伯雷'),
    'tukino': ('Tukino Skifield', '图基诺', '马纳瓦图－旺加努伊'),
    'awakino': ('Awakino Ski Area', '阿瓦基诺', '坎特伯雷'),
}
TITLES = ['中线', '外弧', '回旋线', '折返弯', '长弧线', '双弯']
EXPORT = ROOT / 'public' / 'resorts'


def acquire_terrain(site, horizon=False):
    keys = tile_set(site, grid(site, horizon))
    missing = [k for k in keys if not path(k).exists()]
    if missing and not online:
        raise FileNotFoundError('Missing terrain tiles. Use --download to fetch these once.')
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(fetch, missing))


def club_lifts():
    """Preserve original reference IDs and positions. No guessed cables."""
    by_name = {entry[0]: key for key, entry in CLUB.items()}
    result = {key: [] for key in CLUB}
    with (WORK / 'lifts.geojson').open('rb') as f:
        for line in f:
            if b'"iso3166_1Alpha2":"NZ"' not in line:
                continue
            record = json.loads(line.strip().rstrip(b','))
            p = record['properties']
            names = [s['properties']['name'] for s in p['skiAreas']]
            for name in names:
                if name not in by_name or p['status'] != 'operating':
                    continue
                coords = record['geometry']['coordinates']
                if coords[0][-1] > coords[-1][-1]:
                    coords.reverse()
                p['sources'] = [short_ref(k) for k in p['sources']]
                result[by_name[name]].append((p, coords, ''))
    for key, lifts in result.items():
        assert len(lifts) == 3, key
        lifts.sort(key=lambda entry: entry[1][0][2]-entry[1][-1][2])
    return result


def design(key, lifts, date):
    flight = key in FACES
    uid = 'nz-' + key
    if flight:
        start, finish, name, title, region, local = FACES[key]
        lon, lat = CENTRES[key]
        mn, me = metres(lat)

        def point(pos):
            n, e = (np.array(pos)-170) * 28
            return lon+e/me, lat+n/mn

        anchors = [(point(start), point(finish))]
    else:
        title, name, region = CLUB[key]
        anchors = [(line[-1][:2], line[0][:2]) for _, line, _ in lifts]
        lon, lat = np.mean(np.reshape(anchors, (-1, 2)), axis=0)
        mn, me = metres(lat)
        local = '拖牵坡'
    origin = np.array([lon, lat])
    scale = np.array([me, mn])
    axes = (np.array(anchors)-origin) * scale
    span = np.ceil(np.max(np.abs(axes), axis=(0, 1))*2+650).astype(int)
    site = dict(id=uid, origin=origin.tolist(), span=span[::-1].tolist(), metres=[mn, me])
    acquire_terrain(site)
    dem, step, _, _ = sample(site)
    centre = (np.array(dem.shape) - 1) / 2

    def xy(lane):
        return lane / scale + origin

    def height(lane):
        coords = (centre + lane[:, ::-1]/step).T
        assert coords.min() >= 0 and np.all(coords.max(axis=1) < dem.shape), key
        return map_coordinates(dem, coords, order=1)

    routes = []
    for j, (a, b) in enumerate(axes):
        length = np.linalg.norm(b-a)
        direction = (b-a)/length
        side = np.array([-direction[1], direction[0]])
        t = np.linspace(0, 1, max(14, round(length/32)))
        direct = a + np.outer(t, b-a)
        span = min(196 if flight else 92, length*.146)
        # Curves meet at shared terminals on this particular face. Their
        # length, bend frequency and phase vary with both site and tow.
        phase = (list(FACES).index(key) if flight else list(CLUB).index(key)+j)*.48
        count = 6 if flight else (3 if length > 475 else 2 if length > 110 else 1)
        for i, k in enumerate([.21, -.82, .89, -.27, -.50, .58][:count]):
            bend = np.sin(t*np.pi)*(k+.158*np.sin((4+i*.43)*np.pi*t+phase))
            lane = direct + np.outer(span*bend, side)
            heights = gaussian_filter1d(height(lane), .92)
            if not flight:
                ends = np.array([lifts[j][1][-1][2], lifts[j][1][0][2]])
                heights += np.interp(t, [0, 1], ends-heights[[0, -1]])
            # Slightly grade small DEM reversals to keep the game descending.
            assert heights[0] > heights[-1] and np.isfinite(heights).all()
            heights = .84*np.minimum.accumulate(np.maximum(heights, heights[-1])) + .16*np.linspace(heights[0], heights[-1], len(t))
            pos = np.column_stack([xy(lane), heights]).tolist()
            label = (local if flight else f'{local} {j+1}') + ' · ' + TITLES[i]
            kind = 'freeride' if flight else 'intermediate' if (heights[0]-heights[-1])/length < .27 else 'advanced'
            props = dict(id=f'sim-{j}-{i}', ref=f'S{j+1}{i+1}', name=label, difficulty=kind, sources=[])
            routes.append((props, pos, ''))
        if flight:
            # The transfer follows a separate offset arc, clear of the piste.
            arc = direct + np.outer(-np.sin(t*np.pi)*min(260, length*.09), side)
            h = height(arc)
            h[[0, -1]] = np.array(routes[0][1])[[0, -1], 2]
            coords = np.column_stack([xy(arc), h])[::-1].tolist()
            lifts.append((dict(id='air', name='模拟直升机接驳', liftType='airlift', sources=[], occupancy=5), coords, ''))
    meta = dict(id=uid, name=name, local=title, aliases=[key, title, '模拟雪线'], named=True, code='NZ',
                country='新西兰', region=region, city='', simulation='air' if flight else 'tow')
    area_file(meta, (routes, lifts), {})
    raw = json.loads((STAGE / 'raw' / (uid+'.json')).read_bytes())
    for horizon in (False, True):
        acquire_terrain(raw, horizon)
    target = EXPORT / uid
    target.mkdir(exist_ok=True, parents=True)
    put(target / 'site.bin', package(meta, date))
    put(target / 'trace.bin', overview(raw))
    save(target / 'scenario.json', dict(area=meta, data=raw, date=date,
        warning='模拟路线，仅供游戏。' + ('模拟飞行接驳，无索道。' if flight else '上山轨迹来自 OpenSkiData。'),
        attribution='Mapzen Terrain Tiles · OpenSkiData / OpenStreetMap contributors · ODbL 1.0',
        license='https://opendatacommons.org/licenses/odbl/1-0/'))
    print(uid, name, len(routes), len(lifts), meta['km'], 'km', meta['drop'], 'm', flush=True)
    return meta


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download', action='store_true', help='Allow missing public DEM tiles to be fetched')
    online = parser.parse_args().download
    snapshot = json.loads((STAGE / 'catalog.json').read_bytes())['date']
    ropes = club_lifts()
    rows = [design(key, ropes.get(key, []), snapshot) for key in (*CLUB, *FACES)]
    save(ROOT / 'public/lodge/nz.json', dict(date=snapshot, areas=rows))
