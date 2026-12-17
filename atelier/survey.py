"""All design work uses (north, west, elevation) ground metres. Blender converts once."""
import csv
import json
import math
from pathlib import Path

import numpy as np
import aerials
from scipy.interpolate import CubicHermiteSpline
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely import Polygon

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "atelier/data/yunding"
CACHE = ROOT / "build/yunding"
PUBLIC = ROOT / "public/resorts/yunding"
CACHE.mkdir(parents=True, exist_ok=True)
PUBLIC.mkdir(parents=True, exist_ok=True)
SURVEY = json.loads((SOURCE/"survey.json").read_text())
DEM = gaussian_filter(np.load(SOURCE/"heights.npy"), .50)
DATUM = 1570
RNG = np.random.default_rng(20221216)


def ground(x, y):
    """Copernicus GLO-30 is pixel-is-point. No extra half-cell offset."""
    x,y = np.broadcast_arrays(x,y)
    u = (41.-SURVEY["origin"][1]-x/SURVEY["metres"][1])*3600-70
    v = (SURVEY["origin"][0]-115-y/SURVEY["metres"][0])*3600-1360
    return map_coordinates(DEM,[u.reshape(-1),v.reshape(-1)],order=3).reshape(x.shape)-DATUM


def way(osm):
    return np.array(SURVEY["ways"][str(osm)]["points"], dtype=float)


def length(p):
    return np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]


def smooth(points, step=3.0):
    """C1 fairing preserving the control points, followed by even arc-length sampling."""
    p = np.array(points, dtype=float)
    p = p[np.r_[True, np.linalg.norm(np.diff(p,axis=0),axis=1)>.3]]
    s = length(p)
    direction = np.diff(p,axis=0)/np.diff(s)[:,None]
    tangents = (np.vstack((direction,direction[-1]))+np.vstack((direction[0],direction)))*.5
    curve = CubicHermiteSpline(s,p,tangents)
    dense = curve(np.linspace(0,s[-1],max(10,int(s[-1])+1)))
    d = length(dense)
    ticks = np.linspace(0,d[-1],round(d[-1]/step)+1)
    return np.column_stack([np.interp(ticks,d,v) for v in dense.T])


def unit(v):
    return v / np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-9)


def sideways(direction):
    return np.stack([-direction[...,1],direction[...,0]],axis=-1)


def at(p, t):
    """Position and left normal of an evenly spaced path at fractional progress."""
    i = min(len(p)-2, max(0, int(t*(len(p)-1))))
    a = max(0, min(1, t*(len(p)-1)-i))
    return p[i]*(1-a)+p[i+1]*a, sideways(unit(p[min(i+2,len(p)-1)]-p[max(0,i-1)]))


def routes():
    paths = {}
    for row in csv.DictReader((SOURCE/"runs.csv").open()):
        uid, osm = row["id"],row["osm"]
        coords = way(osm) if osm else None
        note = ''
        quality = 'survey'
        # 1A continues down the common return to the base. Keep the shared part addressable as 2A.
        if uid=='1A':
            coords = np.vstack([coords,way(1353185035)[1:]])
            note = '后段与剪秋萝共用回程坡面。'
            quality = 'shared'
        if uid=='22A':
            note = '黑道段之后经共用回程段接至 22 号索道下站。'
            coords = np.vstack([coords,way(771168520)[1:]])
            quality = 'shared'
        if uid=='1G':
            coords = [[292,957],[358,967],[423,949],[520,947],[595,925],[657,899]]
            note = '山脊连接段，依据雪场图推定走向。'
            quality = 'estimated'
        if uid=='6O':
            coords = [[1124,764],[1178,739],[1230,675],[1288,641],[1359,604],[1407,556],[1422,512]]
            note = '连接薰衣草与芍药花一侧，走向按示意图推定。'
            quality = 'estimated'
        if uid in ('6K','6L'):
            quality = 'partial'
            direction='云顶至万龙' if uid=='6K' else '万龙至云顶'
            note=direction+'的连接道，仅展示有记录的一段。'
        if uid=='8C': note='当季参数表另在这里列出空中技巧设施。缺少独立线形，本模型仅标注该信息。'
        if uid=='6D': note='与坡面障碍技巧赛段共用坡面。'
        if uid=='6E': note='U 型场地位于该区域，竞技滑行可在场地列表查看。'
        if uid=='6A': note='沿山脊绕向 6 号索道下站，与障碍追逐场地共用部分坡面。'
        if uid=='6C': note='平行大回转场地位于该区域。'
        paths[uid] = dict(id=uid,name=row['name'],level=row['level'],length=int(row['length']),
            width=int(row['width'] or 0) or None, angle=int(row['angle'] or 0) or None,
            source=quality, note=note, osm=[int(osm)] if osm else [],
            p=smooth(coords), corridor=float(row['width'] or (28 if uid=='22E' else 24)))
    # An unnumbered mogul practice strip recorded by OSM. Outside the 32-item resort table.
    paths['ZP']=dict(id='ZP',name='拉链蘑菇',level='intermediate',length=None,width=None,angle=None,
        source='practice',note='地图记录的中级雪包练习坡，位于 1 号索道下方，不计入 32 条编号雪道。',
        osm=[1349252978],p=smooth(way(1349252978),1.4),corridor=15.)
    paths['1A']['osm'].append(1353185035)
    paths['22A']['osm'].append(771168520)
    # The competition pipe has a 220 m sliding surface at 18 degrees, with entry and run-out.
    pipe = way(771169115)
    axis=unit(pipe[1]-pipe[0])
    start=pipe[0]+axis*22
    end=start+axis*220*math.cos(math.radians(18))
    pipepts=np.array([start-axis*20,start,end,end+axis*43])
    original=way(984421415)
    heading=unit(original[-1]-original[0])
    mid=(original[0]+original[-1])/2
    ae=np.array([mid-heading*aerials.END/2,mid+heading*aerials.END/2])
    # The Beijing 2022 team guide, competition plan on p.81, shows a straight
    # PGS beside slopestyle. Today's 6C centreline curves away from this axis.
    pgs = [[831,728],[1254,355]]
    # The two cross courses fork in the upper part of 6A. The mapped cross
    # way runs through the southern hairpin of the snowboard branch. Infer
    # the ski branch and shared approaches from the plan and DEM contours.
    cross = way(1349252977)
    ridge = way(878706035)
    sx = np.vstack(([[1016,1011]],ridge[7:14],[
        [1286,910],[1297,890],[1298,837],[1309,818],[1328,805],[1356,804],
        [1383,819],[1401,824],[1415,815],[1423,788],[1430,761],[1441,742],
        [1471,732]],cross[15:],ridge[27:32],[[1328,365]]))
    sbx = np.vstack((ridge[7:13],cross,ridge[27:32],[[1345,395]]))
    for uid, name, pts, osmid, width, note in [
        ('HP','U 型场地',pipepts,771169115,34,'雪槽长 220 m，宽 22 m，壁高 7.2 m，槽沿倾角 82°。模型另含进出段。'),
        ('SS','坡面障碍技巧',way(771168497),771168497,48,'金莲花一侧。按冬奥赛制布置三段道具、三组跳台和长城式挡风雪墙。'),
        ('AE','空中技巧',ae,984421415,34,'7A 比赛区。助滑 72 m，四座跳台分为 66° 和 71° 两组。跟拍选手从 2 号台起跳，向落地坡翻转两周。'),
        ('MO','雪上技巧',way(956358946),956358946,32,'7B 比赛区。250 m 主段设两处跳台，模型另含起步与减速区。'),
        ('SX','障碍追逐 · 双板',sx,1349252977,26,'四人双板追逐。与单板路线共用首尾，中段走北侧分支。依据冬奥竞赛区图和地形推定。'),
        ('SBX','障碍追逐 · 单板',sbx,1349252977,26,'同一场地的单板分支。中段取地图追逐道的南侧弯道，起终点沿芍药花一带推定。'),
        ('PGS','平行大回转',pgs,771168494,42,'紫丁香一带的红蓝两线，各 28 道旗门、26 次转弯。赛道轴线依据冬奥竞赛区图推定。')]:
        paths[uid]=dict(id=uid,name=name,level='park',length={'HP':220,'MO':250,'SS':600,'SX':1240,'SBX':1310,'PGS':583}.get(uid),
            width={'HP':22,'MO':19}.get(uid),angle={'HP':18,'MO':28}.get(uid),source='event',
            note=note,osm=[osmid],p=smooth(pts,1.4),corridor=width)
    paths['PGS']['gates']=dict(first=.012,last=.988,count=28,lane=10.4,offset=4.)
    paths['SBX']['variantOf']='SX'
    for key in ('SX','SBX'): paths[key]['osm'].append(878706035)
    return paths


def lifts():
    rows = []
    for r in csv.DictReader((SOURCE/"lifts.csv").open()):
        rows.append(dict(id=r['id'],name=r['id']+' 号索道',type=r['type'],seats=int(r['seats']),
            length=float(r['length']),drop=float(r['drop']) if r['drop'] else None,
            count=int(r['count']),source=r['source'],osm=int(r['osm']),p=way(r['osm'])))
    return rows


def buildings():
    records = []
    for key, rec in SURVEY["ways"].items():
        if rec["kind"] not in ('yes','apartments','hotel'): continue
        shape=way(key)
        poly=Polygon(shape)
        x,y=poly.centroid.coords[0]
        corners=np.array(poly.minimum_rotated_rectangle.exterior.coords)
        sides=np.diff(corners,axis=0)
        dims = np.linalg.norm(sides,axis=1)
        a=sides[dims.argmax()]
        angle=math.atan2(a[1],a[0])
        if angle>math.pi*.5: angle-=math.pi
        if angle<-math.pi*.5: angle+=math.pi
        records.append(dict(id=key,name=rec['name'],center=[x,y],angle=angle,
            size=[max(dims),min(dims)],kind=rec["kind"],shape=shape.tolist()))
    return records


# These control polygons describe only the presentation cut and the snow aprons.
# They intentionally extend slightly beyond the mapped skiable terrain.
def outline():
    corners = np.array([
        [-1690,-1410],[-1000,-1500],[-150,-1290],[500,-1075],[1110,-865],
        [1520,-424],[1740,160],[1830,816],[1600,1135],[880,1370],
        [165,1325],[-400,960],[-985,555],[-1470,524],[-1660,-370]])
    poly = Polygon(corners).buffer(-165,join_style=1).buffer(165,quad_segs=10)
    border = poly.exterior
    samples = np.array([border.interpolate(i).coords[0] for i in np.linspace(0,border.length,552,endpoint=False)])
    if not Polygon(samples).exterior.is_ccw: samples=samples[::-1].copy()
    return samples


PATHS = routes()
LIFTS = lifts()
BUILDINGS = buildings()
BORDER = outline()
APRON = [
    (-110,-835,150,80),(-1150,-1090,88,69),(355,958,152,70),(764,-619,82,69),
    (1075,3,135,103),(1216,219,130,92),(1102,-57,76,50),(-644,231,80,49),
    (-397,-973,158,44),(624,-708,89,46),(1317,-223,40,31)]
CARPETS = [
    way(1368996336),np.array([[-1016.,-1101.],[-870.,-1108.]]),
    np.array([[36.,-891.],[168.,-859.]])]
# 3 lift aprons, village access lanes and a small service track.
LANES = [
    smooth([[-1620,-1340],[-1215,-1319],[-865,-1250],[-500,-1196],[-195,-1121],
            [12,-1050],[300,-974],[580,-883],[850,-781],[1020,-751],[1217,-585],[1352,-437]]),
    smooth([[-835,-1235],[-799,-1141],[-744,-1090],[-546,-1002],[-327,-960],[-184,-905]]),
    smooth([[849,-784],[906,-636],[1055,-369],[1142,-194],[1131,-71],[1093,48]])]
