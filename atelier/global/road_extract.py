"""Extract car roads and turn restrictions for Beijing and Zhangjiakou."""
from __future__ import annotations

import osmium

from transport_extract import cached
from transport_sources import CACHE

PBF = 'hebei.osm.pbf'
BOUNDS = 114.69, 39.43, 117.06, 41.18
LOCAL_AREAS = [(116.41,39.514), (116.589,40.079), (116.309,40.04), (116.346,39.945),
               (115.78,40.531), (116.855,40.333)]
ROAD_CLASSES = {
    'motorway': 90, 'trunk': 70, 'primary': 55, 'secondary': 45, 'tertiary': 36,
    'unclassified': 30, 'residential': 24, 'service': 14, 'living_street': 10,
    'motorway_link': 38, 'trunk_link': 35, 'primary_link': 32,
    'secondary_link': 28, 'tertiary_link': 25,
}
PARKINGS = {
    1153883040, 260231716, 1368622239, 1368622248, 1368622269, 1369422344,
    1369422343, 1424968475, 1368600407, 1368600389, 1155097176, 1155097171,
    1368622273, 965399202, 965399199, 1425235620, 1425235619, 1153478375,
    966370417, 499449159, 860112149, 684153440, 729741308, 105145943, 989366555, 412874614,
}
DENY = {'no', 'private', 'delivery', 'customers', 'agricultural', 'forestry', 'permit', 'emergency'}
IMPASSABLE = {'block', 'bollard', 'cycle_barrier', 'fence', 'jersey_barrier', 'bus_trap', 'stile', 'wall'}


def inside(x, y):
    x0, y0, x1, y1 = BOUNDS
    return x0 <= x <= x1 and y0 <= y <= y1


def local(x, y):
    if x <= 115.75 and y >= 40.435:
        return True
    return any(abs(x-u) < .028 and abs(y-v) < .023 for u,v in LOCAL_AREAS)


def access(tags):
    for name in ('motorcar', 'motor_vehicle', 'vehicle', 'access'):
        if tags.get(name):
            return tags.get(name)
    return ''


def raw_map():
    stamp = osmium.io.Reader(str(CACHE / PBF)).header().get('osmosis_replication_timestamp')
    graph = osmium.FileProcessor(CACHE / PBF).with_locations().with_filter(
        osmium.filter.KeyFilter('highway', 'barrier', 'restriction', 'restriction:motorcar',
                                'restriction:motor_vehicle', 'amenity', 'aeroway', 'building'))
    segments, turns, closed, targets = [], [], [], {}
    for obj in graph:
        tags = obj.tags
        if obj.is_node():
            if obj.location.valid() and inside(obj.location.lon, obj.location.lat):
                if tags.get('barrier') in IMPASSABLE or access(tags) in DENY:
                    closed.append(obj.id)
        elif obj.is_way():
            kind = tags.get('highway')
            if kind not in ROAD_CLASSES and obj.id not in PARKINGS:
                continue
            if not obj.nodes or not obj.nodes[0].location.valid():
                continue
            if not inside(obj.nodes[0].lon, obj.nodes[0].lat):
                continue
            # Retain last-mile streets near the terminals and a compact
            # through-road network elsewhere on the longer Beijing journeys.
            if (kind and kind.removesuffix('_link') not in {'motorway','trunk','primary','secondary'}
                    and not local(obj.nodes[0].lon, obj.nodes[0].lat)):
                continue
            points = [(n.ref, n.lon, n.lat) for n in obj.nodes if n.location.valid()]
            if obj.id in PARKINGS:
                if points[-1] == points[0]:
                    points.pop()
                targets['w' + str(obj.id)] = [sum(v) / len(v) for v in zip(*[p[1:] for p in points])]
            if (kind not in ROAD_CLASSES or access(tags) in DENY or tags.get('area') == 'yes'
                    or tags.get('service') in {'driveway', 'emergency_access', 'alley'}
                    or tags.get('surface') in {'ground', 'mud', 'grass', 'sand'}):
                continue
            if len(points) != len(obj.nodes) or len(points) < 2:
                continue
            info = {k:tags.get(k) for k in ('highway', 'name', 'ref', 'junction', 'oneway', 'oneway:motor_vehicle',
                                             'oneway:motorcar', 'maxspeed', 'maxspeed:forward', 'maxspeed:backward',
                                             'surface', 'service') if tags.get(k)}
            segments.append([obj.id, info, points])
        elif obj.is_relation() and tags.get('type') == 'restriction':
            if set((tags.get('except') or '').split(';')) & {'vehicle', 'motorcar', 'motor_vehicle'}:
                continue
            rule = tags.get('restriction:motorcar') or tags.get('restriction:motor_vehicle') or tags.get('restriction')
            if not rule or not rule.startswith(('no_', 'only_')):
                continue
            roles = {'from': [], 'to': [], 'via': []}
            for member in obj.members:
                if member.role in roles:
                    roles[member.role].append([member.type, member.ref])
            turns.append([obj.id, rule, roles])
    ways = {k for k, *_ in segments}
    turns = [row for row in turns if any(way in ways for _, way in row[-1]['from'])
             and (row[1].startswith('only_') or any(way in ways for _, way in row[-1]['to']))]
    return {'date':stamp, 'bounds': BOUNDS, 'ways':segments, 'turns':turns,
            'closed':closed, 'destinations':targets}


def roads():
    return cached('road-network-jingzhang', [PBF], raw_map)


if __name__ == '__main__':
    data = roads()
    print('OSM date', data['date'])
    print('Ways', len(data['ways']), 'points', sum(len(w[-1]) for w in data['ways']))
    print('Restrictions', len(data['turns']), 'closed', len(data['closed']), 'access points', len(data['destinations']))
