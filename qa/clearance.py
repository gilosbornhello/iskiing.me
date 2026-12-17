"""Plan-distance checks of moving skiers against fixed props on the actual course."""
import json
from pathlib import Path
import subprocess
import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

root=Path(__file__).resolve().parents[1]
s=json.loads((root/'build/yunding/scene.json').read_text())
assert [r['id'] for r in s['routes']]==[r['id'] for r in json.loads((root/'public/resorts/yunding/atlas.json').read_text())['routes']]
raw=subprocess.check_output(['node','--import','tsx','atelier/traces.mjs'],cwd=root)
trace=np.frombuffer(raw,dtype='<f4').reshape(-1,6)
ids=np.array([r['id'] for r in s['routes']])[trace[:,0].astype('i')]
dist=trace[:,2]
xy=trace[:,3:5].astype('d')
print(len(xy),'poses on',len(set(ids)),'routes at 0.5 m steps')
failures=[]
margins={}

def check(key,r,d):
    margins[key]=min(margins.get(key,1e5),float(np.min(d))-r)
    if not np.any(d<r): return
    for uid in np.unique(ids[d<r]):
        idx=np.flatnonzero((ids==uid)&(d<r))
        i=idx[np.argmin(d[idx])]
        failures.append(f'{uid} {key} at {dist[i]:.1f} m, closest {d[i]:.2f} m, target {r} m, pos {xy[i].round(2)}, {len(idx)} samples')

def nodes(key,r,pts):
    if not len(pts):return
    d,_=cKDTree(np.asarray(pts)[:,:2]).query(xy)
    check(key,r,d)

def shape(key,r,pts):
    a,b,c,d=pts.bounds
    k=(xy[:,0]>a-10)&(xy[:,1]>b-10)&(xy[:,0]<c+10)&(xy[:,1]<d+10)
    gap=np.full(len(k),10.)
    gap[k]=sh.distance(pts,sh.points(xy[k]))
    check(key,r,gap)

for b in s['buildings']:
    shape('Lodge',1.,sh.Polygon(b['shape']))
trees=np.load(root/'build/yunding/populations.npy')
nodes('Tree',5.,trees[trees[:,3]<4])
nodes('Rock',5.,trees[trees[:,3]>=4])
for lift in s['lifts']:
    nodes('Tower',2.5,lift['towers'][1:-1])
    for x,y,z,h,a in (lift['towers'][0],lift['towers'][-1]):
        ax=np.array([np.cos(a),np.sin(a)])
        side=np.array([-ax[1],ax[0]])
        shape('Station',.5,sh.Polygon([[x,y]+u*ax+v*side for u,v in [(-15.5,-10.5),(15.5,-10.5),(15.5,10.5),(-15.5,10.5)]]))
nodes('Post',1.5,[p[:2] for p in s['posts']])
nodes('Lamp',1.5,[p['base'] for p in s['lamps']])
assert len(s['events']['gates'])==56
for x,y,z,a,side in s['events']['gates']+s['events']['pennants']:
    shape('Gates',1.3,sh.LineString([(x,y),(x+1.65*np.cos(a),y+1.65*np.sin(a))]))
nodes('Windsock',1.3,s['events']['socks'])
nodes('Jump',1.3,[np.array(j['pos'][:2])+sign*j['width']*np.array([np.cos(j['angle']),np.sin(j['angle'])]) for j in s['events']['jumps'] if j['route']!='AE' for sign in (-1,1)])
for c in s['carpets']: shape('Carpet',2.,sh.LineString(c))
for rail in s['events']['rails']:
    if rail['type']!='paint':shape('Rail',1.45,sh.LineString(rail['p']))
for wall in s['events']['walls']:shape('Windbreak',2.6,sh.LineString(wall))
print('Minimum margin above threshold (m)',{k:round(v,2) for k,v in margins.items()})
if failures:raise SystemExit('\n'.join(failures))
