"""Build compact, optional map reference layers from Natural Earth vectors."""
import gzip
import hashlib
import json
import sys
from pathlib import Path
from urllib.request import urlopen

from shapely.geometry import shape

CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('build/geography')
OUTPUT = Path('public/planet')
CACHE.mkdir(parents=True, exist_ok=True)
OUTPUT.mkdir(parents=True, exist_ok=True)
BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
catalog = json.loads(Path('public/global/catalog.json').read_bytes())
countries = {area['code'] for area in catalog['areas']}


def features(slug):
    name = f'ne_{slug}.geojson'
    source = CACHE / name
    if not source.exists():
        with urlopen(BASE + name, timeout=60) as resp:
            source.write_bytes(resp.read())
    print(name, hashlib.sha256(source.read_bytes()).hexdigest())
    return json.loads(source.read_bytes())['features']


def store(name, obj):
    body = json.dumps(obj, separators=(',', ':'), ensure_ascii=False).encode()
    data = gzip.compress(body, compresslevel=9, mtime=0)
    print(name, len(data))
    (OUTPUT / (name + '.bin')).write_bytes(data)


def lines(slug, tolerance):
    paths = []
    for feature in features(slug):
        if not feature.get('geometry'):
            continue
        g = shape(feature['geometry']).simplify(tolerance, preserve_topology=False)
        for line in list(g.geoms) if g.geom_type == 'MultiLineString' else [g]:
            if line.is_empty or line.length < tolerance * .6:
                continue
            # Millidegree deltas. Split long features to cheaply cull non-visible sections.
            pts = list(line.coords)
            for start in range(0, len(pts) - 1, 96):
                last_x = last_y = 0
                path = []
                for x, y in pts[start:start + 97]:
                    new_x, new_y = round(x * 1000), round(y * 1000)
                    if new_x != last_x or new_y != last_y:
                        path.extend([new_x - last_x, new_y - last_y])
                        last_x, last_y = new_x, new_y
                if len(path) >= 4:
                    paths.append(path)
    return paths


towns = []
for feature in features('10m_populated_places'):
    p = feature['properties']
    x, y = feature['geometry']['coordinates']
    if p['ISO_A2'] not in countries and p['SCALERANK'] > 3:
        continue
    label = p['NAME_ZH'] or p['NAME']
    towns.append([round(x, 4), round(y, 4), label, int(p['SCALERANK']), p['POP_MAX']])
towns.sort(key=lambda p: (p[3], -p[4]))
store('places', [p[:4] for p in towns])
store('outline', [lines('50m_coastline', .045), lines('50m_admin_0_boundary_lines_land', .045)])
store('states', lines('10m_admin_1_states_provinces_lines', .029))
