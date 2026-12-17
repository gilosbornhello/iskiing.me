"""Read the large public extracts once. The reduced records stay in scratch."""
from __future__ import annotations

import argparse
import json
import re
import zipfile
from collections import Counter

import osmium

from sources import save
from transport_sources import CACHE, load_record


def cached(name, sources, read):
    inputs = [load_record(key)['sha256'] for key in sources]
    output = CACHE / (name + '.json')
    manifest = CACHE / (name + '.source')
    if not output.exists() or not manifest.exists() or json.loads(manifest.read_bytes()) != inputs:
        data = read()
        save(output, data)
        save(manifest, inputs)
        return data
    return json.loads(output.read_bytes())


def scan_geonames():
    result = {}
    with zipfile.ZipFile(CACHE / 'allCountries.zip') as archive, archive.open('allCountries.txt') as rows:
        for raw in rows:
            if b'\tS\tRST' not in raw and b'\tS\tAIRP\t' not in raw:
                continue
            row = raw.decode('utf-8').split('\t')
            key, main, ascii_name, _, lat, lon, _, kind, country, _, region = row[:11]
            if len(country) != 2 or kind not in ('RSTN', 'RSTP', 'AIRP'):
                continue
            result[key] = [kind, main, ascii_name, country, region, float(lat), float(lon), {}]
    print('GeoNames by type', Counter(r[0] for r in result.values()), flush=True)
    # Exclude historic and slang variants. The current native spelling and a
    # Chinese translation may coexist, and airport codes are needed for joins.
    languages = {'zh', 'zh-CN', 'zh-Hans', 'zh-TW', 'zh-Hant', 'iata', 'icao',
                 'de', 'fr', 'it', 'ja', 'ko', 'ru', 'en', 'es', 'ar', 'pt', 'pl',
                 'nb', 'no', 'sv', 'tr', 'fi', 'uk', 'cs', 'sl', 'bg', 'el', 'fa'}
    ids = {key.encode('ascii') for key in result}
    with zipfile.ZipFile(CACHE / 'alternateNamesV2.zip') as archive, archive.open('alternateNamesV2.txt') as names:
        for raw in names:
            try:
                key = raw.split(b'\t', 2)[1]
                if key not in ids:
                    continue
                _, k, lang, text, preferred, short, slang, historic, *_ = raw.decode('utf-8').split('\t')
                if lang not in languages or not text or slang == '1' or historic == '1':
                    continue
                choices = result[k][-1]
                if lang not in choices or preferred == '1' and not short:
                    choices[lang] = text
            except (IndexError, ValueError):
                continue
    return result


def geonames():
    return cached('transport-geonames', ['allCountries.zip', 'alternateNamesV2.zip'], scan_geonames)


def read_nodes(file, tags):
    reader = osmium.FileProcessor(CACHE / file, osmium.osm.NODE)
    for obj in reader.with_filter(osmium.filter.TagFilter(*tags)):
        if obj.location.valid():
            yield 'n' + str(obj.id), obj.location.lon, obj.location.lat, dict(obj.tags)


def china_nodes():
    def collect():
        return list(read_nodes('china.osm.pbf', [('railway', 'station'), ('railway', 'halt')]))
    return cached('china-nodes', ['china.osm.pbf'], collect)


def china_express():
    """Mapped stops on G-numbered train relations, not nearby tracks."""
    def collect():
        links = {}
        graph = osmium.FileProcessor(CACHE/'china.osm.pbf', osmium.osm.RELATION)
        for line in graph.with_filter(osmium.filter.TagFilter(('route','train'))):
            if not re.match(r'^G[0-9]+', line.tags.get('ref') or ''):
                continue
            for node in line.members:
                if node.type == 'n' and node.role in ('stop','station','stop_position','stop_entry_only','stop_exit_only'):
                    links[node.ref] = 'r' + str(line.id)
        points = osmium.FileProcessor(CACHE/'china.osm.pbf', osmium.osm.NODE)
        return [['n'+str(p.id), p.location.lon, p.location.lat, p.tags.get('name:zh') or p.tags.get('name') or '',
                 links[p.id]] for p in points.with_filter(osmium.filter.IdFilter(list(links))) if p.location.valid()]
    return cached('china-express', ['china.osm.pbf'], collect)


def china_lines():
    """Stop membership in OSM high-speed infrastructure relations.

    A station can be next to a line without belonging to it. Never infer
    high-speed service from the coordinate of the nearest railway track.
    """
    def collect():
        nodes = {int(k[1:]) for k, *_ in china_nodes()}
        members = {}
        graph = osmium.FileProcessor(CACHE/'china.osm.pbf', osmium.osm.RELATION)
        for line in graph.with_filter(osmium.filter.TagFilter(('route','railway'))):
            t = line.tags
            name = t.get('name:zh') or t.get('name') or ''
            if t.get('highspeed') != 'yes' and not re.search('高速|高铁|客专|客运专线',name):
                continue
            if (t.get('state') in {'proposed','construction','abandoned','disused'} or
                    t.get('railway') in {'proposed','construction','abandoned','disused'} or
                    re.search('预留|货运|在建|拟建|改线中|规划', name)):
                continue
            for member in line.members:
                if member.type == 'n' and member.ref in nodes:
                    members['n'+str(member.ref)] = 'r'+str(line.id)
        return members
    return cached('china-highspeed-lines',['china.osm.pbf'],collect)


def region_nodes():
    def collect():
        return list(read_nodes('hebei.osm.pbf', [('railway', 'station'), ('railway', 'halt')]))
    return cached('region-nodes', ['hebei.osm.pbf'], collect)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', choices=['geonames', 'china', 'hebei'])
    args = parser.parse_args()
    result = {'geonames': geonames, 'china': china_nodes, 'hebei': region_nodes}[args.source]()
    print(args.source, len(result))
