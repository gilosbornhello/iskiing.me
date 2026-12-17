"""Choose repeated launch slots for pistes that cross or share the same runout.

The mountain is always active, including while scrubbing. Quantise the length of
interacting laps to divisors of a 20 minute cycle. For any two paths the same
relative arrival times recur modulo the GCD of their periods. Test those
residues against all spatial near neighbours on the shipped snow surface.
"""
from collections import defaultdict
import json
import math
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'build/yunding'
FILE=ROOT/'public/resorts/yunding/atlas.json'
CYCLE=1200
# Keep long and short shared runs commensurate. Park arcs use their original clock.
LAPS={'1A':6,'2A':12,'1B':18,'1C':6,'6A':5,'6C':10,'6K':60,'6L':90,'6O':25,'8D':12,'8C':12,'8E':18,
      '8A':33,'8B':40,'22F':18,'22E':6,'22G':18,'22D':7,'22A':11,'22C':33,'22B':49}
ISOLATED={'AE','MO','HP'}
PRIORITY=['PGS','SX','SBX','SS','1A','2A','8D','8C','6A','6C','1C','22D','22A','22F','1E','1G']
tracks=np.fromfile(CACHE/'pacing.f32',dtype='<f4').reshape(-1,5)
routes=defaultdict(list)


class Track:
    def __init__(self,rec):
        self.id=rec['id']
        self.n=rec['number']
        self.laps=LAPS.get(self.id,round(CYCLE/rec['duration']))
        self.period=rec['duration'] if self.id in ISOLATED else CYCLE/self.laps
        self.rate=rec['duration']/self.period
        assert .90<self.rate<1.1,(self.id,self.rate)
        if rec['level']=='park':assert abs(self.rate-1)<1.e-9
        row=tracks[rec['first']:rec['first']+rec['count']]
        self.p=np.r_[row[:,0].astype('d'),1.]
        self.times=np.r_[row[:,1].astype('d')/self.rate,self.period]
        self.xyz=row[:,2:].astype('d')
        self.tree=cKDTree(self.xyz)
        self.start=None
        self.forbidden=[]

    def interaction(self,other,radius):
        # v = t - phase is the first arrival at a given position.
        if (np.any(self.tree.mins>other.tree.maxes+radius) or
                np.any(other.tree.mins>self.tree.maxes+radius)):return
        pairs=self.tree.sparse_distance_matrix(other.tree,radius,output_type='ndarray')
        if not len(pairs):return
        assert self.id not in ISOLATED and other.id not in ISOLATED,(self.id,other.id)
        delta=self.times[pairs['i']]-other.times[pairs['j']]+other.start
        ordered=np.sort(delta)
        group=np.split(ordered,np.flatnonzero(np.diff(ordered)>.23)+1)
        beat=CYCLE/math.lcm(self.laps,other.laps)
        self.forbidden.extend((beat,(g[-1]+g[0])/2,(g[-1]-g[0])/2+.089) for g in group)

    def plan(self,assigned,group,radius):
        for other in assigned:
            self.interaction(other,radius)
        gap=self.period/len(group)
        seed=(ord(self.id[0])*.51+ord(self.id[1])*.126+self.n*.382)%1.
        desire=(self.n+.32+seed*.4)*gap
        if self.id=='PGS':desire=(.146+self.n*.0072)*self.period
        if self.id in ('SX','SBX'):desire=((.112 if self.id=='SX' else .612)+self.n*.008)*self.period
        if self.id in ('SX','SBX','PGS'):
            cand=np.array([desire])
        else:
            delta=np.arange(0,self.period/2,.0375)
            cand=(desire+np.stack((delta,-delta),1).ravel())%self.period
        def avoid(d,center,half):
            return np.abs((cand-center+d*.5)%d-d*.5)>half
        mask=(cand>.003)&(cand<self.period-.003)
        for rival in group[:self.n]:
            if self.id not in ('SX','SBX','PGS'):
                mask&=avoid(self.period,rival.start,.42*gap)
        for beat,center,half in self.forbidden:
            mask&=avoid(beat,center,half)
        if not mask.any():
            raise RuntimeError(f'no clear launch for {self.id}-{self.n} with {len(self.forbidden)} constraints')
        self.start=cand[np.argmax(mask)]
        return float(np.interp(self.start,self.times,self.p))


def solve():
    for rec in json.loads((CACHE/'pacing.json').read_text()):
        item=Track(rec)
        routes[item.id].append(item)
    assigned=[]
    atlas=json.loads(FILE.read_text())
    by_id={r['id']:r for r in atlas['routes']}
    for uid in sorted(routes,key=lambda k:PRIORITY.index(k) if k in PRIORITY else 100):
        riders=routes[uid]
        starts=[r.plan(assigned,riders,3.35) for r in riders]
        by_id[uid]['timing']={'rate':riders[0].rate,'start':starts}
        assigned.extend(riders)
    print('Pacing:',len(assigned),'riders,',sum(len(r.forbidden) for r in assigned),'crossing constraints')
    FILE.write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n')


if __name__=='__main__':solve()
