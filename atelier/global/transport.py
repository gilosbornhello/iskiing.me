"""Generate one world overview and separate country transport files.

The layers are kept independently attributable. Railway nodes in mainland
China come from OSM. Other railway stations come from GeoNames. OurAirports
provides the scheduled airport inventory; GeoNames adds local spellings.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from functools import lru_cache

import numpy as np
import shapefile
from opencc import OpenCC
from pypinyin import lazy_pinyin
from scipy.spatial import cKDTree
from shapely import contains_xy, prepare
from shapely.geometry import shape

from catalogue import gzip_json, put
from names import clean
from sources import EXPORT, ODBL, save
from transport_extract import china_express, china_lines, china_nodes, geonames, region_nodes
from transport_names import (
    AIRPORT_LABELS, BEIJING_ZHANGJIAKOU, CHINA_RAIL, CN_PROVINCES, LOCAL_LANG, RAIL_ALIASES,
)
from transport_sources import CACHE, load_record

OUTPUT = EXPORT / 'transport'
ATTRS = {
    'a': ['OurAirports (public domain), with alternate names from GeoNames', 'https://ourairports.com/data/'],
    'g': ['GeoNames, selected records with edited display labels', 'https://www.geonames.org/',
          'https://creativecommons.org/licenses/by/4.0/'],
    'n': ['© OpenStreetMap contributors, via Geofabrik, selected rail nodes', ODBL],
    'p': ['Natural Earth Admin 1, province names for Chinese rail nodes', 'https://www.naturalearthdata.com/'],
}
PROVINCES = 'ne_10m_admin_1_states_provinces.zip'
CC = OpenCC('t2s')
HAN = re.compile('[\u3400-\u9fff]')
SAFE = re.compile('[a-z0-9-]{1,48}')


@lru_cache(maxsize=16384)
def simplified(text):
    return clean(CC.convert(text)) if text else ''


def chinese(labels):
    return next((simplified(labels[k]) for k in ('zh-CN', 'zh-Hans', 'zh', 'zh-TW', 'zh-Hant')
                 if k in labels and HAN.search(labels[k])), '')


def key(text):
    return ''.join(c for c in unicodedata.normalize('NFKD', text).lower() if c.isalnum())


def make_row(id_, kind, name, local, country, region, lat, lon, source, aliases, iata=''):
    name = clean(name)
    local = clean(local)
    if not SAFE.fullmatch(id_) or not name or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ValueError(f'Invalid record {id_}: {name} at {lon} {lat}')
    seen = {key(s) for s in (name, local, iata)}
    rest = []
    for candidate in aliases:
        if not candidate:
            continue
        label = clean(candidate)
        k = key(label)
        if k and k not in seen and len(label) <= 90:
            rest.append(label)
            seen.add(k)
    return [id_, kind, name, local if name != local else '', country, clean(region),
            round(lat * 1e6), round(lon * 1e6), iata, rest[:7], source]


def airports(places, admins):
    translations = defaultdict(list)
    for record in places.values():
        if record[0] == 'AIRP':
            for key_ in (record[-1].get('iata'), record[-1].get('icao')):
                if key_:
                    translations[key_].append(record)
    with (CACHE / 'airports.csv').open(encoding='utf-8-sig', newline='') as f:
        for item in csv.DictReader(f):
            if item['scheduled_service'] != 'yes' or item['type'] not in ('large_airport', 'medium_airport', 'small_airport'):
                continue
            ident, iata, icao = item['ident'], item['iata_code'], item['icao_code']
            # The legacy Dachuan field was replaced by Dazhou Jinya in 2022.
            # A positive schedule flag alone also admits uncoded test strips.
            if not re.fullmatch('[A-Z]{3}', iata) or ident == 'ZUDX':
                continue
            slug = iata.lower()
            national = item['iso_country']
            lat, lon = float(item['latitude_deg']), float(item['longitude_deg'])
            region, labels = item['municipality'], {}
            for candidate in translations[iata] + translations[icao]:
                _, _, _, cn, admin, y, x, alternatives = candidate
                # IATA codes are sometimes reassigned when an airport is replaced.
                if cn == national and math.hypot(lat-y, (lon-x)*math.cos(math.radians(lat))) < .3:
                    labels = alternatives
                    region = admins.get(national + '.' + admin) or region
                    break
            if national == 'CN':
                region = CN_PROVINCES.get(item['iso_region'].split('-')[-1], region)
            primary = item['name']
            native = labels.get(LOCAL_LANG.get(national, ''), '')
            keywords = [s.strip() for s in item['keywords'].split(',') if HAN.search(s)]
            keyword = next((simplified(s) for s in keywords if s.endswith(('机场', '機場'))), '')
            zh = chinese(labels)
            name = AIRPORT_LABELS.get(iata) or keyword or zh or primary
            aliases = [icao, ident, item['municipality'], native, zh, *keywords]
            if national == 'CN' and HAN.search(name):
                aliases.append(''.join(lazy_pinyin(name.removesuffix('机场').removesuffix('国际'))))
            yield make_row('air-'+slug, 0, name, primary, national, region, lat, lon, 'a'+ident, aliases, iata)


def railways(places, admins):
    seen = set()
    for code, (kind, raw, ascii_name, country, admin, lat, lon, labels) in places.items():
        if kind not in ('RSTN', 'RSTP') or country == 'CN':
            continue
        local = labels.get(LOCAL_LANG.get(country, '')) or raw
        zh = chinese(labels)
        title, mode = RAIL_ALIASES.get(code, (zh or local, 1))
        fingerprint = (country, key(title), round(lat, 4), round(lon, 4))
        if fingerprint in seen:
            continue
        seen.add(fingerprint)
        translations = [raw, ascii_name, labels.get('en'), zh, labels.get('zh')]
        region = admins.get(country + '.' + admin, '')
        yield make_row('rail-g'+code, mode, title, local, country, region, lat, lon, 'g'+code, translations)


def cn_region(name, lon, lat):
    for region, (labels, (x0, y0, x1, y1)) in CHINA_RAIL.items():
        if x0 <= lon <= x1 and y0 <= lat <= y1 and name in labels.split():
            return region
    return ''


def cn_provinces(nodes):
    labels = {}
    points = np.asarray([(x,y) for _,x,y,_ in nodes])
    with shapefile.Reader(str(CACHE / PROVINCES)) as reader:
        for row in reader.iterRecords(fields=['adm0_a3','name_zh']):
            if row['adm0_a3'] != 'CHN':
                continue
            label = next((v for v in CN_PROVINCES.values() if row['name_zh'].startswith(v)), '')
            if not label:
                continue
            polygon = shape(reader.shape(row.oid).__geo_interface__)
            prepare(polygon)
            for i in np.flatnonzero(contains_xy(polygon, points[:,0], points[:,1])):
                labels[nodes[i][0]] = label
    return labels


def express_sources(nodes):
    links = china_lines()
    stops = defaultdict(list)
    for _, x, y, name, relation in china_express():
        if name:
            stops[simplified(name).removesuffix('站')].append((x,y,relation))
    for code, lon, lat, tags in nodes:
        name = simplified(tags.get('name:zh') or tags.get('name')).removesuffix('站')
        for x,y,relation in stops.get(name, ()):
            if math.hypot((lon-x)*.76,lat-y) < .009:
                links[code] = relation
                break
    return links


def cn_railways(nodes, express):
    def priority(row):
        code, _, _, tags = row
        return (code in BEIJING_ZHANGJIAKOU, 'railway:ref' in tags, 'wikidata' in tags,
                tags.get('train') == 'yes', tags.get('public_transport') == 'station')
    seen, flagged = defaultdict(list), set()
    provinces = cn_provinces(nodes)
    for code, lon, lat, tags in sorted(nodes, key=priority, reverse=True):
        # A passenger station is a different feature from a subway terminus,
        # an unbuilt station reservation or a freight-only yard.
        if tags.get('station') not in {None, 'train', 'suburban'}:
            continue
        if tags.get('train') == 'no' or tags.get('public_transport') == 'no':
            continue
        if any(tags.get(k) not in (None,'no') for k in ('disused','abandoned','construction','construction:railway','proposed')):
            continue
        if tags.get('passenger') == 'no' or tags.get('railway:traffic_mode') == 'freight':
            continue
        raw = tags.get('name:zh') or tags.get('name') or ''
        if not HAN.search(raw) or re.search('预留|货场|货运|编组|在建|建设中|规划|废弃|停用|线路所|已撤销|已关闭|旧址|旧站|已废|拆除|停运|物流基地|车场|观光电车|机务段|动车所', raw):
            continue
        if not 73 < lon < 135.1 or not 18.1 < lat < 53.6 or (113.82 < lon < 114.44 and lat < 22.52):
            continue
        short = simplified(raw).removesuffix('站')
        if re.search(r'[\u0600-\u06ff\u1800-\u18af]', short):
            short = max(re.findall('[\u3400-\u9fff·]+', short), key=len).removesuffix('站')
        if not short:
            continue
        if code in BEIJING_ZHANGJIAKOU:
            slug, expected, region = BEIJING_ZHANGJIAKOU[code]
            if short != expected:
                raise ValueError(f'Railway node renamed: {code}, {short}')
        else:
            slug, region = code, cn_region(short, lon, lat)
        if not region and code not in provinces:
            # The regional extract contains adjacent border and offshore data.
            # Omit unassigned nodes instead of guessing the country.
            continue
        if tags.get('train') != 'yes' and not region and not (
            tags.get('public_transport') == 'station' and not tags.get('subway') or
            tags.get('railway:ref') and tags.get('wikidata')
        ):
            continue
        if region and (region, short) in flagged:
            continue
        if any(math.hypot((lon-x)*.76, lat-y) < .012 for x,y in seen[short]):
            continue
        seen[short].append((lon, lat))
        if region:
            flagged.add((region, short))
        mode = 2 if region or tags.get('highspeed') == 'yes' or code in express else 1
        pinyin = ''.join(lazy_pinyin(short))
        local = tags.get('name:en') or pinyin.title()
        synonyms = [pinyin, tags.get('name:zh-Latn-pinyin'), short+'火车站', tags.get('alt_name:en')]
        if mode == 2:
            synonyms.append(short+'高铁站')
        synonyms.extend(tags.get('alt_name','').split(';'))
        if raw.removesuffix('站') != short:
            synonyms.append(raw)
        title = short if short.endswith('乘降所') else short+'站'
        yield make_row('rail-'+slug, mode, title, local, 'CN', region or provinces.get(code,''), lat, lon, code, synonyms)


def spherical(points):
    lat, lon = np.radians(np.array(points, dtype=np.float64)).T
    return np.stack([np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)], axis=1)


def nearest_rail(rows, sites):
    # Use an independent GeoNames/OSM slice per country for cross-border
    # mountains. Do not imply a working international connection by proximity.
    rail = [r for r in rows if r[1]]
    if not rail or not sites:
        return set()
    tree = cKDTree(spherical([(r[6]/1e6, r[7]/1e6) for r in rail]))
    points = spherical([(a['lat'], a['lon']) for a in sites])
    distance, index = tree.query(points, k=min(2, len(rail)))
    return {rail[i][0] for i, d in zip(index.ravel(), distance.ravel()) if d*6371 < 140}


def export(scope, rows):
    if len({r[0] for r in rows}) != len(rows):
        raise ValueError(f'Duplicate stop ID in {scope}')
    rows = sorted(rows, key=lambda r:(r[1] != 2, r[1], r[4], r[2], r[0]))
    origins = {r[10][0] for r in rows}
    if 'a' in origins:
        origins.add('g')
    if 'n' in origins:
        origins.add('p')
    payload = {'v':1, 'scope':scope, 'rows':rows, 'sources':{k:ATTRS[k] for k in sorted(origins)}}
    raw = gzip_json(payload)
    name = 'world' if scope == '*' else scope.lower()
    put(OUTPUT / (name+'.bin'), raw)
    kinds = Counter(r[1] for r in rows)
    return {'air':kinds[0], 'rail':kinds[1], 'highspeed':kinds[2], 'bytes':len(raw),
            'sha256':hashlib.sha256(raw).hexdigest()}


def generate(regional=False):
    places = geonames()
    admins = {}
    for line in (CACHE / 'admin1CodesASCII.txt').read_text().splitlines():
        fields = line.split('\t')
        if len(fields) > 1:
            admins[fields[0]] = fields[1]
    by_country = defaultdict(list)
    sites = defaultdict(list)
    for site in json.loads((EXPORT/'catalog.json').read_bytes())['areas']:
        sites[site['code']].append(site)
    for row in airports(places, admins):
        by_country[row[4]].append(row)
    for row in railways(places, admins):
        by_country[row[4]].append(row)
    cn = region_nodes() if regional else china_nodes()
    express = {} if regional else express_sources(cn)
    for row in cn_railways(cn, express):
        by_country['CN'].append(row)
    missing = set(BEIJING_ZHANGJIAKOU) - {r[10] for r in by_country['CN']}
    if missing:
        raise ValueError(f'Missing Beijing-Zhangjiakou stations: {missing}')
    selected = []
    stats = {}
    for code in sorted(set(sites) | set(by_country)):
        group = by_country[code]
        stats[code] = export(code, group)
        featured = nearest_rail(group, sites[code])
        selected.extend(r for r in group if r[1] != 1 or r[0] in featured or r[10][1:] in RAIL_ALIASES)
    stats['*'] = export('*', selected)
    sources = ['admin1CodesASCII.txt', 'allCountries.zip', 'alternateNamesV2.zip', 'airports.csv',
               'hebei.osm.pbf', PROVINCES] + ([] if regional else ['china.osm.pbf'])
    raw_routes = (OUTPUT/'routes.bin').read_bytes()
    routes = json.loads(gzip.decompress(raw_routes))
    route_files = {
        'pairs':len(routes['pairs']),
        'date':next(iter(routes['pairs'].values()))['date'],
        'sha256':hashlib.sha256(raw_routes).hexdigest(), 'bytes':len(raw_routes),
        'description':'Independently computed directed journeys between public drive-up points. '+
                      'WGS84 [longitude,latitude], km, modelled minutes, not current traffic.',
    }
    save(OUTPUT/'index.json', {
        'version':1, 'scopes':stats, 'credits':ATTRS, 'routes':route_files,
        'inputs':{key:load_record(key) for key in sources},
        'files':'Lowercase ISO alpha-2 + .bin. The * overview is world.bin. All .bin files are UTF-8 gzip JSON.',
        'columns':['id','kind','displayName','localName','country','region','latitudeE6','longitudeE6',
                   'iata','aliases','source'],
        'kinds':['scheduled airport with IATA code','rail station or railway stop','selected high-speed station'],
        'expressRelations':{r[-1]:express[r[-1]] for r in by_country['CN'] if r[-1] in express},
        'scopeChina':'Hebei, Beijing and Tianjin rail only' if regional else 'Geofabrik China passenger rail selection',
        'notes':'Source letters correspond to credits, e.g. n123 is OSM node 123. '+
                'Empty localName repeats displayName. Operational status is not guaranteed.',
    })
    print('World', stats['*'], 'CN', stats['CN'])
    print('Totals', {k:sum(s[k] for code,s in stats.items() if code != '*')
                     for k in ['air','rail','highspeed','bytes']})
    return by_country


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hebei-only', action='store_true', help='Compile a regional CN test build.')
    args = parser.parse_args()
    generate(args.hebei_only)
