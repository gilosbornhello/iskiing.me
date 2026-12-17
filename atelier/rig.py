"""Resolve all site furniture, traffic and sports geometry against the same height field."""
import json, math
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d

from survey import (CACHE, PUBLIC, SOURCE, LIFTS, PATHS, BUILDINGS, CARPETS, DATUM,
                    length, smooth, at, unit, sideways, way)
import aerials as ae
from terrain import JUMPS, PIPE_PLAN, sample, pipe_xy, ae_xy, W, H


def terrain_path(t,xy,offset=0):
    return np.c_[xy,t.height(*xy.T)+offset]


def lift_rig(t,lift):
    # Subdivide unusually large gaps in survey towers. Keep actual station locations.
    p=lift['p']
    split=[p[0]]
    for a,b in zip(p,p[1:]):
        n=math.ceil(np.linalg.norm(a-b)/131)
        split.extend(np.linspace(a,b,n+1)[1:])
    # Keep return bullwheels clear of any survey support inside a terminal.
    points=np.array([p[0]]+[q for q in split[1:-1] if min(np.linalg.norm(q-p[0]),np.linalg.norm(q-p[-1]))>24]+[p[-1]])
    for i,j in [(0,1),(-1,-2)]:
        gap=points[j]-points[i]
        if np.linalg.norm(gap)>80:
            offset=points[i]+unit(gap)*52
            points=np.insert(points,1 if i==0 else -1,offset,axis=0)
    h=t.height(*points.T)
    rise=np.full_like(h,18.2)
    rise[[1,-2]]=12.3
    rise[[0,-1]]=3.78
    spacing=5.2
    normals=unit(sideways(np.gradient(points,axis=0)))
    cumulative=length(points)
    def span(i,uv):
        a,b=points[i:i+2]
        dist=np.linalg.norm(b-a)
        # A horizontal station transfer leads into a sagging free span.
        start=12.3 if i==0 else 0.
        finish=12.3 if i==len(points)-2 else 0.
        free=dist-start-finish
        k=np.clip((uv*dist-start)/free,0.,1.)
        travel=cumulative[i]+uv*dist
        end_distance=np.minimum(travel,cumulative[-1]-travel)
        sag=free*.020*(4*k*(1-k))
        tr=a+(b-a)*uv[:,None]
        line=np.interp(k,[0.,1.],(h+rise)[i:i+2])-sag
        n=unit(normals[i]+(normals[i+1]-normals[i])*uv[:,None])
        return tr,n,line,k,end_distance
    # Solve the worse of the two strands at every span, tapering the required
    # clearance through dedicated loading aprons while keeping the decks fixed.
    for i,(a,b) in enumerate(zip(points,points[1:])):
        tr,n,line,k,e=span(i,np.linspace(0,1,137))
        floor=np.maximum(t.height(*(tr+spacing*n).T),t.height(*(tr-spacing*n).T))
        clearance=3.42+10.36*np.clip((e-15)/50,0,1)
        weight=k if i==0 else 1-k if i==len(points)-2 else np.ones_like(k)
        missing=((clearance+floor-line)/np.maximum(.04,weight)).max()
        if missing>0:
            if i!=0: rise[i]+=missing+.08
            if i+1!=len(points)-1: rise[i+1]+=missing+.08
    assert rise.max()<36, (lift['id'],rise)
    up,down=[],[]
    towers_at=[]
    for i,(a,b) in enumerate(zip(points,points[1:])):
        if i:towers_at.append(len(up))
        dist=np.linalg.norm(b-a)
        step=3. if i in (0,len(points)-2) else 7.
        uv=np.linspace(0,1,max(3,math.ceil(dist/step)+1))
        if not i: uv=np.sort(np.r_[uv,12.3/dist])
        if i==len(points)-2: uv=np.sort(np.r_[uv,1-12.3/dist])
        else: uv=uv[:-1]
        tr,n,line,_,_=span(i,uv)
        up.extend(np.c_[tr+n*spacing,line])
        down.extend(np.c_[tr-n*spacing,line])
    def curve(idx):
        ang=np.linspace(0,np.pi,15)[1:-1]
        n=normals[idx]
        vector=n*np.cos(ang[:,None])-sideways(n)*np.sin(ang[:,None])
        return np.c_[points[idx]+(1 if idx==-1 else -1)*spacing*vector,
                     np.repeat(h[idx]+rise[idx],len(ang))]
    loop=np.vstack((up,curve(-1),down[::-1],curve(0),up[:1]))
    towers=np.c_[points,h,rise,np.arctan2(-normals[:,0],normals[:,1])]
    rig={k:v for k,v in lift.items() if k!='p'}
    ratio=length(np.array(up))[-1]/length(loop)[-1]
    rig.update(loop=loop.round(3),towers=towers.round(3),upEnd=round(ratio,7),upSamples=len(up),
        sheaves=length(np.array(up))[towers_at].round(3).tolist(),
        cabinSpeed=4.8 if lift['id'] in ('1','6') else 4.1)
    print('Lift',lift['id'],'towers',len(towers)-2,'height range',round(min(rise),1),round(max(rise),1))
    return rig


def marker_posts(t):
    posts=[]
    raw=np.vstack([v['p'][::2] for v in PATHS.values() if v['level']!='park'])
    tree=cKDTree(raw)
    for uid,v in PATHS.items():
        if v['level']=='park' or uid in ['6D','6E','6K','6L']: continue
        p=v['p']
        d=length(p)[-1]
        for i,f in enumerate(np.arange(43,d-25,77)/d):
            pt,normal=at(p,f)
            side=1 if i%2 else -1
            xy=pt+side*normal*(v['corridor']*.5+1.65)
            # Avoid wayfinding posts in the middle of junctions.
            if tree.query(xy)[0]<v['corridor']*.45: continue
            posts.append([*xy,t.height(*xy),math.atan2(normal[1],normal[0]),v['level'],i%3==0,uid])
    return posts


def lighting(t):
    """Decorative lighting, public lit routes and night map examples. No live status."""
    poles=[]
    clear=cKDTree(np.vstack([r['p'][::2] for r in PATHS.values()]))
    for uid in ['1A','1C','8E','22G','22A','22D','1B','22E','8D']:
        route=PATHS[uid]
        path=route['p']
        half=route['corridor']*.5
        for i,a in enumerate(np.arange(39,length(path)[-1]-15,60)):
            pt,n=at(path,a/length(path)[-1])
            for side in ([1,-1] if i%4<2 else [-1,1]):
                xy=pt+n*side*(half+1.4)
                if clear.query(xy)[0]<max(9.75,half*.81): continue
                if any(np.linalg.norm(xy-np.array(p['base'][:2]))<23 for p in poles):continue
                h=t.height(*xy)
                face=-side*n
                poles.append(dict(base=[*xy,h],angle=math.atan2(face[1],face[0]),
                    head=[*(xy+face*2.1),h+10.74],aim=pt+n*side*half*.15))
                break
    return poles


def event_furniture(t):
    rails,gate_pairs,jumps=[],[],[]
    for sign in [-1,1]:
        for u in [3.85,10.98,11.25,13.4]:
            along=np.linspace(21.,19.+PIPE_PLAN,108)
            xy=pipe_xy(along,sign*u)
            rails.append(dict(type='paint' if u<12 else 'fence',p=terrain_path(t,xy,.09)))
        p=PATHS['SS']['p']
        xy=[]
        for a in np.linspace(.025,.965,109):
            pos,n=at(p,a)
            xy.append(pos+sign*20.5*n)
        rails.append(dict(type='fence',p=terrain_path(t,np.array(xy),.04)))
    # Parallel gates have the same rhythm and a lateral offset.
    p=PATHS['PGS']['p']
    g=PATHS['PGS']['gates']
    for i,a in enumerate(np.linspace(g['first'],g['last'],g['count'])):
        pt,n=at(p,a)
        for side in [-1,1]:
            xy=pt+n*(side*g['lane']+(-1 if i%2 else 1)*g['offset'])
            gate_pairs.append([*xy,t.height(*xy),math.atan2(n[1],n[0])+(0 if i%2 else math.pi),side])
    for uid,events in JUMPS.items():
        p=PATHS[uid]['p']
        for s,h,run,land in events:
            pt,n=at(p,s/length(p)[-1])
            w=9 if uid=='AE' else 9 if uid=='MO' else 7.1
            ang=math.atan2(n[1],n[0])
            jumps.append(dict(route=uid,d=s,height=h,run=run,landing=land,
                pos=[*pt,t.height(*pt)],angle=ang,width=w))
            if uid=='AE':
                xy=ae_xy(ae.LIP,ae.ACTIVE[1])
                jumps[-1].update(pos=[*xy,t.height(*xy)],vx=ae.VX,angleDeg=ae.ACTIVE[4],inRun=ae.IN_RUN)
    for a in [.107,.213,.324]:
        p=PATHS['SS']['p']
        pt,n=at(p,a)
        for side in [-1,1]:
            ramp=pt+n*(8.3*side)
            xy=ramp+sideways(n)*np.linspace(-8,8,10)[:,None]
            rail=terrain_path(t,xy,.14)
            rail[:,2]+=np.sin(np.linspace(0,math.pi,len(rail)))*(.76 if a>.2 else .15)
            rails.append(dict(type='box' if side>0 else 'bar',p=rail))
    # Crenellated snow windbreak on the west side of the jib line and
    # smaller ears on the final kicker, inspired by the documented 2022 layout.
    walls=[]
    p=PATHS['SS']['p']
    for a,b,side in [(.034,.389,1),(.774,.862,1),(.774,.862,-1)]:
        xy=[]
        for f in np.linspace(a,b,round((b-a)*length(p)[-1]/2.5)+1):
            pos,n=at(p,f)
            xy.append(pos+side*18.4*n)
        walls.append(terrain_path(t,np.array(xy)))
    # Dyes on the berms, pennants on the apex. Keep the public run-in
    # open. Use a single set of markers for the common lower S turns.
    pennants=[]
    for uid,apexes in [('SX',[(313,-1),(409,1),(493,-1),(587,1),(716,-1),(854,1),(980,-1)]),
                       ('SBX',[(279,-1),(362,1)])]:
        p=PATHS[uid]['p']
        span=length(p)[-1]
        for d,sign in apexes:
            edge=[]
            for dist in np.linspace(d-43,d+36,59):
                a,n=at(p,dist/span)
                edge.append(a-sign*n*10.25)
            rails.append(dict(type='paint',p=terrain_path(t,np.array(edge),.06)))
            pt,n=at(p,d/span)
            xy=pt+sign*n*10.4
            pennants.append([*xy,t.height(*xy),math.atan2(n[1],n[0])+(0 if sign>0 else math.pi),sign])
    # Lip caps and side seams make each snow block legible in silhouette.
    for number,offset,dk,height,angle,run in ae.KICKERS:
        a=ae.KNOLL-dk
        for side in [-1,1]:
            xx=ae_xy(np.linspace(a-run,a,34),offset+.84*side)
            rails.append(dict(type='paint',p=terrain_path(t,xx,.026)))
        xx=ae_xy(a,offset+np.linspace(-.91,.91,5))
        rails.append(dict(type='paint',p=terrain_path(t,xx,.032)))
    for side in [-1,1]:
        xx=ae_xy(np.linspace(0,ae.FLAT,86),9.4*side)
        rails.append(dict(type='fence',p=terrain_path(t,xx,.06)))
    for step in (ae.KNOLL,ae.KNOLL+10,ae.TOE):
        xx=ae_xy(step,np.linspace(-8.65,8.65,7))
        rails.append(dict(type='paint',p=terrain_path(t,xx,.025)))
    socks=terrain_path(t,ae_xy(np.array([12.,63.,ae.KNOLL,ae.TOE]),9.8))
    return dict(rails=rails,gates=gate_pairs,pennants=pennants,jumps=jumps,walls=walls,
                socks=socks,kickers=ae.KICKERS)


def to_native(v):
    if isinstance(v,np.ndarray): return v.tolist()
    if isinstance(v,np.generic): return v.item()
    raise TypeError(type(v))


def for_web(xyz,precision=2):
    return np.asarray(xyz)[:,[0,2,1]].__mul__([1,1,-1]).round(precision).tolist()


def write_json(file,content):
    file.write_text(json.dumps(content,ensure_ascii=False,separators=(',',':'),default=to_native,allow_nan=False)+'\n')


# Individual passages around mapped towers, terminal decks and shared race gates.
# Distances are measured in plan metres; (start, end, lateral bias, turn scale, transition).
# These affect animated visitors only. The terrain and public survey stay in place.
PASSAGES = {
    '5A': [(510,579,0,.24,27)],
    '22E': [(800,866,0,.23,29)],
    '1A': [(5,43,2.8,.25,15), (572,601,6,.25,31), (637,665,-.7,.42,21),
           (1206,2051,6,.41,41)],
    'ZP': [(122,152,4.13,.47,22)],
    '1G': [(179,230,-10.5,.18,38)],
    '2A': [(0,839,-6,.41,24), (334,374,-8,.55,31), (755,812,.85,.32,32)],
    '6B': [(655,724,-1.5,.19,34)],
    '6C': [(432,487,18.9,.12,53),(920,1050,4,.41,30)],
    '6D': [(32,601,14,0,32)],
    '6E': [(342,513,-5,.56,45)],
    '22A': [(484,512,0,.42,23), (547,584,-2.2,.34,31)],
}


def assemble(t):
    runs=[]
    for key,row in PATHS.items():
        # Use the same centreline for skiing and visual identification.
        raw=row['p']
        step=(2 if key in ('MO','HP','SS','AE','SX','SBX','ZP') else 7)
        if key=='AE':step=.125
        n=round(length(raw)[-1]/step)
        s=length(raw)
        xy=np.column_stack([np.interp(np.linspace(0,s[-1],n+1),s,c) for c in raw.T])
        if key=='AE': xy=ae_xy(np.linspace(0,ae.END,n+1),ae.ACTIVE[1])
        p=terrain_path(t,xy)
        z=gaussian_filter1d(p[:,2],max(1,10/step))
        uphill=(z-np.minimum.accumulate(z)).max()
        assert z[0]>z[-1], (key,z[0],z[-1])
        assert uphill<3.6, (key,uphill)
        r={k:v for k,v in row.items() if k!='p'}
        if key in PASSAGES: r['passages']=PASSAGES[key]
        if key=='3A': r['stopBefore']=27
        r.update(points=p.round(4 if key=='AE' else 2),modelLength=round(length(p)[-1]),
            top=round(p[0,2]+DATUM),bottom=round(p[-1,2]+DATUM))
        runs.append(r)
    lifts=[lift_rig(t,lift) for lift in LIFTS]
    carpets=[terrain_path(t,np.linspace(*pair,round(np.linalg.norm(pair[1]-pair[0])/6))) for pair in CARPETS]
    events=event_furniture(t)
    # A short training chair beside the moguls is distinct from the five public lifts.
    training=lift_rig(t,dict(id='T',type='chair',name='技巧训练索道',p=way(956358945),
        seats=2,source='survey',length=None,drop=None,count=16,osm=956358945))
    poles=lighting(t)
    scene=dict(routes=runs,lifts=lifts+[training],carpets=carpets,buildings=BUILDINGS,lamps=poles,
               posts=marker_posts(t),events=events)
    write_json(CACHE/'scene.json',scene)
    paths=[{**r,'points':for_web(r['points'],4 if r['id']=='AE' else 2)} for r in runs]
    lines=[{**{k:v for k,v in l.items() if k!='towers'},'loop':for_web(l['loop'])} for l in lifts+[training]]
    write_json(PUBLIC/'atlas.json',dict(version=1,datum=DATUM,routes=paths,lifts=lines,
        locator=dict(west=-H/2,north=W/2,width=H,height=W),
        jumps=[{k:v for k,v in j.items() if k in ['route','d','height','run','landing','vx','angleDeg','inRun']} for j in events['jumps']],
        kickers=events['kickers'],pipePlan=round(PIPE_PLAN,5),lamps=for_web([p['head'] for p in poles]),carpets=[for_web(c) for c in carpets]))
    # Accompany the work with the survey subset used for the map and its attribution.
    (PUBLIC/'survey.json').write_bytes((SOURCE/'survey.json').read_bytes())
    return poles
