"""Extract public building outlines alongside the simulated ski tracks.

Read the same Geofabrik OSM PBF as the transport builder. Keep only public
building type, optional floor count and geometry. No addresses or metadata.
"""
import gzip
import json
import os
import tempfile
from math import floor
from pathlib import Path
import osmium
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
from shapely.prepared import prep
from sources import WORK, ROOT

default_sites = ["xueruyi","thaiwoo","songhua","beidahu","changbaishan","hemu","koktokay","w1101207107","jiangjunshan","yabuli","fulong"]
sites = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else default_sites
out = Path(os.environ.get('ISKIING_VILLAGES',ROOT / 'public/lodge'))
pbf = Path(os.environ.get('ISKIING_VILLAGE_PBF', WORK/'transport/china.osm.pbf'))
out.mkdir(parents=True, exist_ok=True)
nearby = {}
groups = {}
snapshot = osmium.io.Reader(str(pbf)).header().get('osmosis_replication_timestamp', '')[:10]
for id in sites:
    data = json.load(gzip.open(ROOT / 'public/global/sites' / (id+'.bin')))
    lon, lat = data['origin']
    mn, me = data['metres']
    tracks = []
    for r in data['r']+data['l']:
        x=z=0
        pts=[]
        for i in range(0,len(r[8]),3):
            x+=r[8][i]*.1
            z+=r[8][i+1]*.1
            pts.append((x,z))
        tracks.append(LineString(pts))
    lo = unary_union([t.buffer(310,quad_segs=4) for t in tracks])
    blocked = unary_union([t.buffer(10,quad_segs=3) for t in tracks])
    groups[id] = ([],lon,lat,mn,me,prep(lo),prep(blocked))
    x0,z0,x1,z1=lo.bounds
    for y in range(floor((lat+(x0-300)/mn)*10),floor((lat+(x1+300)/mn)*10)+1):
        for x in range(floor((lon+(z0-300)/me)*10),floor((lon+(z1+300)/me)*10)+1):
            nearby.setdefault((x,y),set()).add(id)

def collect(obj):
    if obj.tags.get('aerialway') or obj.tags.get('building') in ('no','construction','ruins','greenhouse','shed'):
        return
    if len(obj.nodes)<4 or len(obj.nodes)>130 or not obj.is_closed():
        return
    p=obj.nodes[0].location
    if not p.valid():return
    matches=nearby.get((floor(10*p.lon),floor(10*p.lat)))
    if not matches or any(not node.location.valid() for node in obj.nodes):return
    coords=[[node.lon,node.lat] for node in obj.nodes]
    for id in matches:
        features,lon,lat,mn,me,lo,blocked=groups[id]
        poly=Polygon([((b-lat)*mn,(a-lon)*me) for a,b in coords])
        if not poly.is_valid or not (38 < poly.area < 44000) or poly.length>1400:continue
        if not lo.intersects(poly.centroid) or blocked.intersects(poly):continue
        props={'area':id,'building':obj.tags.get('building')}
        floors=obj.tags.get('building:levels','')
        if floors.isdigit() and 1<=int(floors)<=22:props['levels']=int(floors)
        features.append({'type':'Feature','id':'way/'+str(obj.id),'properties':props,
                         'geometry':{'type':'Polygon','coordinates':[coords]}})

with tempfile.TemporaryDirectory(dir=WORK) as d:
    reader=osmium.FileProcessor(pbf).with_locations('sparse_file_array,'+d+'/nodes').with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('building'))
    for way in reader:collect(way)

for id,group in groups.items():
    features=group[0]
    print(id,len(features))
    if not features:continue
    data={'type':'FeatureCollection','attribution':'© OpenStreetMap contributors',
          'source':'https://www.openstreetmap.org/copyright',
          'license':'https://opendatacommons.org/licenses/odbl/1-0/','snapshot':snapshot,
          'features':features}
    (out/(id+'.json')).write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False)+'\n')
