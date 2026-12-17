"""Create a small, reproducible survey for the miniature. Coordinates in ground metres.
Re-run only to update the survey. Normal builds read the frozen files offline.
"""
import csv
import hashlib
import json
import math
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image

DEST = Path(__file__).parent / "data/yunding"
LAT, LON = 40.948, 115.418
# Local tangent plane using radii of curvature of WGS 84 at the origin.
sin2 = math.sin(math.radians(LAT))**2
den = 1 - 0.00669437999014 * sin2
METRES_LAT = math.pi/180 * 6378137 * (1 - 0.00669437999014)/den**1.5
METRES_LON = math.pi/180 * 6378137 * math.cos(math.radians(LAT))/math.sqrt(den)


def xy(lon, lat):
    return [round((lat-LAT)*METRES_LAT, 2), round((LON-lon)*METRES_LON, 2)]


def read_osm(path):
    elements = json.loads(Path(path).read_bytes())['elements']
    nodes = {w['id']:xy(w['lon'], w['lat']) for w in elements if w['type']=='node'}
    ids = {int(r['osm']) for c in ('runs','lifts') for r in csv.DictReader((DEST/(c+'.csv')).open()) if r['osm']}
    ids.update([771168520, 771169115, 956358945, 956358946, 984421415, 1349252977,
                1349252978, 1368996336, 468688157, 468688715, 469398412, 1153883028])
    ids.update(w['id'] for w in elements if w['type']=='way' and 1368622240 <= w['id'] <= 1368622270 and 'building' in w.get('tags',{}))
    ways = {}
    for w in elements:
        if w['type']!='way' or w['id'] not in ids: continue
        tags = w.get('tags',{})
        ways[str(w['id'])] = dict(name=tags.get('name',''), version=w['version'],
            kind=tags.get('aerialway',tags.get('building','piste')),
            points=[nodes[n] for n in w['nodes']])
    assert len(ways)==len(ids), ids-set(map(int, ways))
    meta = dict(credit="© OpenStreetMap contributors, ODbL 1.0",
        copyright="https://www.openstreetmap.org/copyright",date="2026-12-16",
        source="https://api.openstreetmap.org/api/0.6/map.json?bbox=115.394,40.927,115.488,40.994",
        origin=[LON,LAT],metres=[METRES_LON,METRES_LAT], axes=["north","west"], ways=ways)
    (DEST/'survey.json').write_text(json.dumps(meta, ensure_ascii=False, separators=(',',':'))+'\n')
    print(len(ways),'ways')


def read_block(tif, row, index):
    # Windows within the N40/N41 E115 cloud-optimized GeoTIFFs, point registration.
    with Image.open(tif) as im, open(tif,'rb') as fp:
        t=im.tag_v2
        assert im.size==(3600,3600) and t[33922][3:5]==(115.,float(row+1))
        assert t[317]==3 and t[259]==8 and t[322]==t[323]==1024
        fp.seek(t[324][index])
        raw=zlib.decompress(fp.read(t[325][index]))
    # Floating point predictor (TIFF Technical Note 3).
    diff=np.frombuffer(raw,'u1').reshape(1024,-1)
    block=np.cumsum(diff,axis=1,dtype='u1').reshape(1024,4,1024).transpose(0,2,1)
    return block.copy().view('>f4').reshape((1024,1024)).astype('<f4')


def read_dem(tif):
    dem=read_block(tif,40,1)
    sample=dem[70:310,1360-1024:1660-1024].astype('<f4')
    assert 800 < sample.min() < sample.max() < 2300
    np.save(DEST/'heights.npy',sample)
    print('Elevation sample',sample.shape, hashlib.sha256(sample.tobytes()).hexdigest())


def horizon(south,north):
    """Merge the two GLO-30 blocks without duplicating the 41st parallel.
    Downsample at a 76 m pitch for the extended, close-camera landscape only.
    Increasing row is north and increasing column is west, matching the diorama.
    """
    from scipy.ndimage import gaussian_filter, map_coordinates
    elevation=np.vstack((read_block(north,41,13)[:528],read_block(south,40,1)))
    v=np.arange(-128,129,dtype='f8')*76.
    x,y=np.meshgrid(v,v,indexing='ij')
    u=(41.-LAT-x/METRES_LAT)*3600+528
    col=(LON-115-y/METRES_LON)*3600-1024
    assert u.min()>0 and u.max()<len(elevation)-1 and col.min()>0 and col.max()<1023
    sample=map_coordinates(gaussian_filter(elevation,.70),[u,col],order=3)
    assert 500<sample.min()<sample.max()<2600
    np.save(DEST/'horizon.npy',sample.astype('<f4'))
    print('Outlying ridges',sample.shape,sample.min(),sample.max())


if __name__=='__main__':
    read_osm(sys.argv[1])
    read_dem(sys.argv[2])
    if len(sys.argv)>3: horizon(sys.argv[2],sys.argv[3])
