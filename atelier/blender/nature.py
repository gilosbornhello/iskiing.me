"""Linked winter trees, snow-capped stones and a layered physical cut surface."""
import math
import random
import numpy as np
from meshkit import Piece, TAU, circle, tint, SNOW, ICE, STEEL, DARK


def spruce(seed,close):
    rng=random.Random(408+seed)
    p=Piece()
    # Branchlets alternate dark under-boughs and uneven snow caps.
    needles=['356061','235352','194749','123D41'][seed]
    snow=['E3EEF6','D1E7F1','BCDAE6','9ABFCA'][seed]
    if close:
        p.tube((0,0,-.11),(0,0,.89),.027,'564035',6,.010)
        for k,(z,span,r) in enumerate([(.11,.342,.227),(.236,.341,.206),(.374,.339,.177),(.51,.307,.146),
                                        (.637,.26,.116),(.742,.272,.079)]):
            count=12 if k<4 else 10
            th=TAU/count
            phase=(k*1.736+seed*.651)
            bottom=[]; edge=[]; mid=[]; top=[]
            for i in range(count):
                a=th*i+phase
                rr=r*rng.uniform(.84,1.16)*(1 if i%2 else .67)
                h=z+(.037 if i%2==0 else -.014)+rng.uniform(-.027,.026)
                x,y=rr*math.cos(a),rr*math.sin(a)
                bottom.append((x*.86,y*.86,h-.013))
                edge.append((x,y,h+.018))
                mid.append((x*.84,y*.84,h+(.085 if seed>=2 else .053)))
                top.append((x*.03,y*.03,z+span))
            p.loft([bottom,edge,mid,top],[tint(needles,.81),needles,snow])
            if k<3:
                for i in range(1,count,4):
                    x,y,h=mid[i]
                    p.tube((x*.72,y*.72,h+.01),(x*1.11,y*1.11,h+.028),.024,snow,4,.005)
    else:
        # Tiny distant silhouettes have a very low triangle budget.
        for k,(z,r,ht) in enumerate([(.035,.213,.613),(.29,.179,.485),(.548,.119,.484)]):
            n=5
            a=k*1.803
            base=circle(0,0,r,r,z,n,a)
            layer=circle(0,0,r*.75,r*.75,z+ht*(.31+.071*seed),n,a)
            p.loft([base,layer],needles,False)
            for j in range(n):
                p.poly([layer[j],layer[(j+1)%n],(.014,-.006,z+ht)],snow)
    return p


def stone(seed):
    rng=random.Random(127+seed)
    obj=Piece()
    n=6+seed
    ang=.58
    shape=[(math.cos(TAU*i/n+ang)*rng.uniform(.78,1.06),math.sin(TAU*i/n+ang)*.81,rng.random()) for i in range(n)]
    obj.loft([[(x,y,-.69) for x,y,z in shape],
              [(x*.89,y*.94,z*.34+.14) for x,y,z in shape],
              [(x*.87,y*.91,z*.32+.18) for x,y,z in shape],
              [(x*.59-.065,y*.45,z*.16+.51) for x,y,z in shape]],
             [['81929F','647986','98A7AE','788D9F'],'B1C9D8',SNOW])
    return obj


def island(brim):
    """Snow over a porcelain blue core, with two fine horizontal reveals."""
    obj=Piece()
    xy=brim[:,:2]
    elevations=brim[:,2]
    n=len(xy)
    normals=np.roll(xy,-1,axis=0)-np.roll(xy,1,axis=0)
    normals=normals[:,[1,0]]*[1.,-1.]
    normals/=np.linalg.norm(normals,axis=1)[:,None]
    phase=np.linspace(0,TAU,n,endpoint=False)
    def ring(distance,z):
        return np.c_[xy+normals*distance,np.broadcast_to(z,n)].tolist()
    def var(k):
        return 2.5*np.sin(phase*7+k)+np.cos(phase*11+k)*2.
    # All loops CCW, bottom to top. No enormous cap spanning the open snow surface.
    bands=[
        (-18,-8,'6C90AC'),(-9,-3,'60839D'),(-5,3,'90B1C8'),
        (-5,9,'CDE1EC'),(-5,13,'88ABC2'),(-5,17,'93B5C9'),
        (-4,elevations*.25+10+var(1),'9EBCCF'),(-4,elevations*.49+5+var(2),'ABC9DB'),
        (-3,elevations*.72+var(1),'B7D3E2'),(-2,elevations*.85+var(0),'CADFEB'),
        (-2,elevations-12,'D4E8F4'),(1.9,elevations-9,'DCEFF7'),
        (2.3,elevations-4,'EBF7FE'),(0,elevations,'FFFFFF')]
    obj.loft([ring(d,z) for d,z,_ in bands],[v[2] for v in bands[1:]],False)
    obj.face(reversed(range(n)),DARK)
    return obj
