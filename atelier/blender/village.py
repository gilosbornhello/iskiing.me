"""Interpret mapped building footprints as winter miniatures."""
import math
import random
import numpy as np
from meshkit import (Piece, rect, GLASS, STEEL, STEEL_L, DARK, RED, ICE, WOOD, INK, SNOW,
                     OCHRE, gable, tint)


def pavilion():
    # Golden eaves and a continuous ribbon of glazing on the ridge.
    p=Piece()
    p.box((0,0,-1.55),(46,33,4.3),'8196A5',3.)
    p.box((0,0,1.2),(48,35,1.1),SNOW,3.)
    p.loft([rect(0,0,39,25,1.65,2.4),rect(0,0,40.2,26.8,9.66,3.0),
            rect(0,0,41.4,27.0,10.7,3.),rect(0,0,39,25.5,16.1,2.6)],[GLASS,DARK,'315269'])
    for i in range(-5,6):
        for side in [-1,1]:
            p.box((i*3.4,side*13.46,8.87),(.39,.65,14.2),'BD8953')
    for side in [-1,1]:
        p.box((side*20.21,0,8.3),(.8,4.5,15.4),WOOD)
        p.box((0,side*13.78,2.4),(33,.94,1.8),DARK)
    # Upswept, offset roof leaves in amber timber.
    for k in [-1,0,1]:
        x=k*15.6
        h=17.3 if k else 20.1
        outline=[(x-10,-17,h+1-k*1.8),(x+10,-17,h+1+k*1.8),
                 (x+10,17,h+k*1.8),(x-10,17,h-k*1.8)]
        p.loft([[(a,b,c-2.5) for a,b,c in outline],outline,[(a,b,c+.55) for a,b,c in outline]],
               ['D18A37',SNOW])
    for i in range(3):
        p.box((0,-18.5-i*.65,1.23-.4*i),(14,1,1.),STEEL_L)
    p.tube((18,6,18),(18,6,30),.17,STEEL)
    p.poly([(18,6,29.8),(23.7,6,29.6),(23.,6,26.5),(18,6,26.7)],RED)
    return p


def facade(p,a,b,z,levels,rng,balcony=False):
    vec=b-a
    length=float(np.linalg.norm(vec))
    if length<5: return
    tan=vec/length
    normal=np.array([tan[1],-tan[0]])
    span=length/(max(1,int(length/4.67)))
    def xy(d,stand):
        return a+tan*d+normal*stand
    def panel(left,right,bottom,top,depth,col):
        p1=xy(left,depth)
        p2=xy(right,depth)
        p.poly([(*p1,z+bottom),(*p2,z+bottom),(*p2,z+top),(*p1,z+top)],col)
    for j in range(levels):
        floor=3.8*j
        if length>10:
            panel(0,length,floor+.02,floor+.45,.14,'744633' if balcony else STEEL)
        for i in range(round(length/span)):
            start=span*i
            tone=rng.choice(['274659','294759','416579','6D8993','3F6273','FFD58D'])
            panel(start+span*.132,start+span*.869,floor+.73,floor+3.3,.17,tone)
            if balcony and i%3:
                panel(start+span*.465,start+span*.51,floor+.73,floor+3.3,.20,'CBD3CC')
        if balcony and length>18:
            u,v=xy(.03,.02),xy(length-.03,.02)
            s,t=xy(.03,.99),xy(length-.03,.99)
            p.poly([(*u,z+floor+.5),(*s,z+floor+.5),(*t,z+floor+.5),(*v,z+floor+.5)],ICE)
            panel(.03,length-.03,floor+.9,floor+1.,.93,'332F2E')
            for i in range(round(length/span)+1):
                panel(i*span-.163,i*span+.163,floor+.4,floor+1.2,.93,DARK)


def lodge(record):
    rng=random.Random(int(record['id']))
    p=Piece()
    shape=np.array(record['shape'])[:-1]
    z=record['height']
    # Counterclockwise outline.
    if np.sum(shape[:,0]*np.roll(shape[:,1],-1)-shape[:,1]*np.roll(shape[:,0],-1))<0: shape=shape[::-1]
    grand=record['id']=='468688715'
    world=record['id']=='468688157'
    floors=8 if grand else 5 if world else rng.choice([4,5,6,7])
    if record['id']=='1368622270': floors=2
    roof=floors*3.8
    wall=rng.choice(['DED1B5','BFA78C','C5B8A2','CCC6B4','C5A78C'])
    if grand: wall='968275'
    def loop(height):
        return [(x,y,z+height) for x,y in shape]
    p.loft([loop(-6.),loop(.38),loop(3.84),loop(roof),loop(roof+.85),loop(roof+1.6)],
           ['778390','887668',wall,'67504A',SNOW])
    for a,b in zip(shape,np.roll(shape,-1,axis=0)):
        facade(p,a,b,z,floors,rng,grand or world or record['name']=='山麓酒店')
    width,depth=record['size']
    if len(shape)==4 and width>21:
        r=Piece()
        gable(r,(0,0,roof+1.55),width+2.5,depth+2.42,min(5,depth*.3),SNOW,rng.choice(['93493C','674C42','BB6B43']))
        for s in [-1,1]:
            r.box((s*width*.29,1.5,roof+4.42),(3.15,3.36,6.),'855645')
            r.box((s*width*.29,1.5,roof+7.67),(3.53,3.74,.67),SNOW)
            r.box((s*width*.46,-depth/2-.7,roof*.5),(1.5,1.25,roof),'84563F')
        p.add(r,(*record['center'],z),record['angle'])
    if grand:
        # Continuous central ridge with the two transverse wings below it.
        crown=Piece()
        gable(crown,(0,0,roof+1.5),173,24.5,5.62,SNOW,'88513D')
        tower=Piece()
        tower.box((0,0,roof*.51),(12.,27.,roof+8.32),'665147')
        tower.box((0,13.6,roof*.53),(8.,.47,roof+.4),GLASS)
        tower.box((0,0,roof+4.92),(13.67,28.,1.),SNOW)
        for x in [-52.,18.]:
            crown.add(tower,(x,0,0))
        crown.box((10,17.,5.),(50,10.,1.15),DARK)
        crown.box((10,17.,5.7),(50,10.,.62),SNOW)
        for i in range(5):
            crown.tube((-12+i*11,20.,-.5),(-12+i*11,20.,5.),.37,STEEL)
        p.add(crown,(-138.,-944.,z),.299)
    if world:
        cap=Piece()
        for x in [-32,0,32]:
            gable(cap,(x,0,roof+1.3),32.4,24.5,6.1,SNOW,'814735')
        p.add(cap,(766.,-689.,z),.85)
    return p


def village(scene,collection):
    for b in scene['buildings']:
        if b['id']=='1153883028':
            piece=Piece().add(pavilion(),(*b['center'],b['height']),b['angle'])
            piece.bake('Summit_Jinhua',collection)
            continue
        place='GrandHotel' if b['id']=='468688715' else 'WorldHotel' if b['id']=='468688157' else b['id']
        lodge(b).bake('Lodge_'+place,collection)
