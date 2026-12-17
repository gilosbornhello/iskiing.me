"""Local directed passenger-car routing, independent of any public demo API.

This models travel time, not traffic or navigation. Terminal/parking access
is a named OSM feature snapped to the nearest connected public car road.
"""
from __future__ import annotations

import heapq
import math
import re
from collections import Counter, defaultdict

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from shapely import LineString

from catalogue import gzip_json, put
from road_extract import ROAD_CLASSES, roads
from sources import EXPORT, ODBL, save
from transport_extract import region_nodes
from transport_sources import CACHE

STOPS = {
    'rail-qinghe': ('w684153440', '清河站'),
    'rail-beijingbei': ('w860112149', '北京北站站房附近'),
    'air-pkx': ('w729741308', '北京大兴国际机场停车区'),
    'air-pek': ('w105145943', '北京首都国际机场 2 号停车楼'),
    'rail-chongli': ('n8930800105', '崇礼站'),
    'rail-taizicheng': ('w1425235620', '太子城站东侧停车区'),
    'rail-zhangjiakou': ('n843052502', '张家口站'),
    'air-zqz': ('w966370417', '张家口宁远机场 T2 航站楼'),
    'rail-xuanhuabei': ('n4759822025', '宣化北站'),
    'rail-xiahuayuanbei': ('n4759822044', '下花园北站'),
}
TARGETS = {
    'xiaohaituo': ('w989366555', '延庆 · 高山滑雪中心山脚附近停车区'),
    'nanshan': ('w412874614', '南山滑雪场停车场'),
    'wanlong': ('w260231716', '万龙 · 双龙酒店附近停车区'),
    'genting': ('w1368622239', '密苑云顶 · 1 索附近停车区'),
    'thaiwoo': ('w1369422344', '太舞 · 停车区'),
    'cuiyunshan': ('w1368600407', '翠云山银河 · 停车区'),
    'fulong': ('w1155097176', '富龙 · 西侧停车区'),
}
PROVENANCE = 'https://download.geofabrik.de/asia/china/hebei.html'
SCALE = 84180, 111050


def metres(a, b):
    """Local WGS84 meridian and prime vertical radii for one short edge."""
    x, y = a
    dx, dy = b[0] - x, b[1] - y
    lat = math.radians(y + dy * .5)
    sx = 111412.84 * math.cos(lat) - 93.5 * math.cos(3 * lat)
    sy = 111132.92 - 559.82 * math.cos(2 * lat)
    return math.hypot(dx * sx, dy * sy)


def speed(tags, direction):
    normal = ROAD_CLASSES[tags['highway']]
    value = tags.get('maxspeed:' + direction) or tags.get('maxspeed', '')
    match = re.fullmatch(r'(\d+)(?:\s*km/h)?', value)
    if match and 0 < float(match[1]) <= 130:
        normal = min(normal, float(match[1]) * .9)
    if tags.get('surface') in {'gravel', 'unpaved', 'compacted'}:
        normal = min(normal, 20)
    if tags.get('junction') == 'roundabout':
        normal = min(normal, 22)
    return normal


class TurnRules:
    """Node rules plus via-way sequences. Skip roads with ambiguous rules."""
    def __init__(self, data):
        self.forbidden, self.only = defaultdict(set), defaultdict(set)
        self.ban_sequence, self.allow_sequence = defaultdict(set), defaultdict(set)
        self.prefixes = set()
        self.closed = set()
        referenced = {k for _, _, roles in data['turns'] for role in roles.values() for ty,k in role if ty=='w'}
        shape = {w:{p[0] for p in pts} for w,_,pts in data['ways'] if w in referenced}
        for _, rule, roles in data['turns']:
            sources = {k for _, k in roles['from']}
            targets = {k for _, k in roles['to']}
            via = roles['via']
            only = rule.startswith('only_')
            if not via or not targets:
                self.closed.update(sources)
                continue
            if len(via) == 1 and via[0][0] == 'n':
                for source in sources:
                    (self.only if only else self.forbidden)[via[0][1], source].update(targets)
                continue
            if any(ty != 'w' for ty, _ in via):
                self.closed.update(sources)
                continue
            through = tuple(k for _, k in via)
            # A missing road in this reduced graph already prevents the turn.
            if not all(k in shape for k in through):
                if only:
                    self.closed.update(sources)
                continue
            for source in sources:
                if source not in shape:
                    continue
                path = (source, *through)
                if any(not (shape[a] & shape[b]) for a,b in zip(path,path[1:])):
                    self.closed.add(source)
                    continue
                if only:
                    for at in shape[source] & shape[through[0]]:
                        self.only[at, source].add(through[0])
                for j in range(1, len(path)+1):
                    self.prefixes.add(path[:j])
                    if only and 1 < j < len(path):
                        self.allow_sequence[path[:j]].add(path[j])
                (self.allow_sequence if only else self.ban_sequence)[path].update(targets)
        self.starts = {p[0] for p in self.prefixes}

    def next(self, node, previous, path, way):
        control = node, previous
        if way in self.forbidden.get(control, ()) or control in self.only and way not in self.only[control]:
            return None
        if previous == way:
            return path
        if not path:
            return (way,) if way in self.starts else ()
        for i in range(len(path)):
            suffix = path[i:]
            if way in self.ban_sequence.get(suffix, ()):
                return None
            if suffix in self.allow_sequence and way not in self.allow_sequence[suffix]:
                return None
        chain = path + (way,)
        for i in range(len(chain)):
            if chain[i:] in self.prefixes:
                return chain[i:]
        return ()


class RoadMap:
    def __init__(self, data):
        self.date = data['date'][:10]
        self.rules = TurnRules(data)
        self.edges = defaultdict(list)
        self.coords = {}
        self.arcs = {}
        self.names = {}
        self.references = {**data['destinations'], **{k:[x, y] for k, x, y, _ in region_nodes()}}
        blocked = set(data['closed'])
        can_stop = set()
        # Collapse straight-through road vertices, retaining their original
        # polyline for distance and rendering. Preserve all station approaches.
        counts = Counter(k for _,_,pts in data['ways'] for k,_,_ in pts)
        pins = {k for k,n in counts.items() if n > 1}
        pins.update(node for node, _ in [*self.rules.only, *self.rules.forbidden])
        del counts
        nearby = set()
        for ref, _ in [*STOPS.values(), *TARGETS.values()]:
            x, y = self.references[ref]
            for u in range(round(x*100)-1, round(x*100)+2):
                for v in range(round(y*100)-1, round(y*100)+2):
                    nearby.add((u,v))
        serial = 0
        for way, tags, points in data['ways']:
            if way in self.rules.closed:
                continue
            kind = tags['highway']
            forward = speed(tags, 'forward')
            backward = speed(tags, 'backward')
            self.names[way] = tags.get('name') or tags.get('ref') or kind
            one = tags.get('oneway:motorcar') or tags.get('oneway:motor_vehicle') or tags.get('oneway')
            if not one and (kind == 'motorway' or tags.get('junction') in {'circular', 'roundabout'}):
                one = 'yes'
            if one in ('reversible', 'alternating'):
                continue
            start, length = 0, 0.
            for j in range(1, len(points)):
                u, x, y = points[j-1]
                v, lon, lat = points[j]
                if u in blocked or v in blocked:
                    start, length = j, 0.
                    continue
                length += metres((x, y), (lon, lat))
                if j+1 < len(points) and v not in pins and (round(lon*100),round(lat*100)) not in nearby:
                    continue
                u, x, y = points[start]
                coords = points[start:j+1]
                start = j
                if u != v and length > 0:
                    self.coords[u], self.coords[v] = (x,y), (lon,lat)
                    serial += 1
                    if one not in ('-1', 'reverse'):
                        self.arcs[serial] = (v, way, length, length*3.6/forward, coords)
                        self.edges[u].append(serial)
                    if one not in ('yes', 'true', '1'):
                        self.arcs[-serial] = (u, way, length, length*3.6/backward, coords[::-1])
                        self.edges[v].append(-serial)
                    if not kind.endswith('_link') and kind not in ('motorway', 'trunk'):
                        can_stop.update([u, v])
                length = 0.
        lookup = {n:i for i, n in enumerate(self.coords)}
        src = [lookup[u] for u in self.edges for _ in self.edges[u]]
        dst = [lookup[self.arcs[serial][0]] for row in self.edges.values() for serial in row]
        links = csr_matrix((np.ones(len(src), dtype=bool), (src, dst)), shape=(len(lookup),)*2)
        _, groups = connected_components(links, directed=True, connection='strong')
        largest = np.argmax(np.bincount(groups))
        self.stops = sorted(k for k in can_stop if groups[lookup[k]] == largest)
        self.tree = cKDTree(np.asarray([self.coords[n] for n in self.stops]) * SCALE)
        print(len(self.coords), 'junctions,', len(self.arcs), 'directed arcs,',
              len(self.rules.closed), 'roads excluded for incomplete turn records')

    def entrance(self, key):
        delta, idx = self.tree.query(np.asarray(self.references[key]) * SCALE)
        node = self.stops[idx]
        names = {self.names[self.arcs[serial][1]] for serial in self.edges[node]}
        print(key, 'snaps', round(delta), 'm to', node, self.coords[node], ', '.join(sorted(names)))
        if delta > 340:
            raise ValueError('Entrance too far from car road: ' + key)
        return node

    def draw(self, previous, state, seconds):
        route, length = [], 0.
        while state in previous:
            route.append(self.arcs[state[1]])
            state = previous[state]
        points = [self.coords[state[0]]]
        for _, _, span, _, geom in reversed(route):
            length += span
            points.extend((x,y) for _,x,y in geom[1:])
        # Simplify only for display. Length and time always use the raw edges.
        threshold = 8 if length < 100000 else 17
        path = LineString(np.asarray(points) * SCALE).simplify(threshold, preserve_topology=False)
        compact = (np.asarray(path.coords) / SCALE).round(6).tolist()
        return {'km': round(length/1000, 2), 'minutes': max(1, round(seconds/60)), 'points':compact}

    def paths(self, start, ends):
        pending = set(ends)
        first = start, 0, ()
        distance = {first: 0}
        heap = [(0, first)]
        previous = {}
        while heap and pending:
            seconds, state = heapq.heappop(heap)
            if distance[state] < seconds:
                continue
            node, serial, history = state
            if node in pending:
                pending.remove(node)
                yield node, self.draw(previous, state, seconds)
            prior = self.arcs[serial][1] if serial else 0
            for edge in self.edges[node]:
                if edge == -serial:
                    continue
                nxt, way, _, cost, _ = self.arcs[edge]
                path = self.rules.next(node, prior, history, way)
                if path is None:
                    continue
                new, slot = seconds + cost, (nxt, edge, path)
                if new < distance.get(slot, math.inf):
                    distance[slot] = new
                    previous[slot] = state
                    heapq.heappush(heap, (new, slot))
        if pending:
            raise ValueError(f'Unreachable car destinations {pending}')


def build():
    graph = RoadMap(roads())
    nodes = {key:graph.entrance(ref) for key, (ref, _) in {**STOPS, **TARGETS}.items()}
    legs = {}
    for key, start in nodes.items():
        goals = TARGETS if key in STOPS else STOPS
        by_node = {nodes[d]:d for d in goals}
        for end, leg in graph.paths(start, by_node):
            legs[key, by_node[end]] = leg
    pairs = {}
    for stop, (station_id, origin) in STOPS.items():
        for area, (carpark_id, destination) in TARGETS.items():
            go, back = legs[stop, area], legs[area, stop]
            direct = metres(graph.coords[nodes[stop]], graph.coords[nodes[area]]) / 1000
            if (min(go['km'], back['km']) + .01 < direct * .998 or
                    max(go['km'], back['km']) > direct * 4 + 2):
                raise ValueError(f'Review distance {stop}/{area}')
            pair = {'to':go, 'from':back, 'destination':destination, 'date':graph.date,
                    'source':PROVENANCE, 'origin':origin, 'originId':station_id,
                    'destinationId':carpark_id, 'roadNodes':[nodes[stop], nodes[area]]}
            pairs[stop + '/' + area] = pair
            print(stop, area, go['km'], back['km'], 'min', go['minutes'], back['minutes'])
    data = {'v':1, 'pairs':pairs, 'source':'© OpenStreetMap contributors, via Geofabrik',
            'license':ODBL, 'notice':'Simulated driving routes and time. Not for navigation.'}
    save(CACHE / 'drives.json', data)
    put(EXPORT / 'transport/routes.bin', gzip_json(data))
    return data


if __name__ == '__main__':
    build()
