import { Vector3 } from 'three'
import type { Atlas, Jump, Run } from '../data/resorts'
import type { Network } from '../lodge/network'
import { clamp, ease, mix, type HeightField, type Way } from '../scene/field'
import type { Medal } from './types'

const probeA = new Vector3(), probeB = new Vector3(), frame = new Vector3()
export const raceDistance = 500
export const gateCount = 8

/** Directly normalising the chord of a near 180° bend would flip the
 * lateral axis in one frame. Integrate unwrapped segment headings instead
 * so even two coincident points have a continuous average direction. */
class Turns {
  private readonly distances:Float64Array
  private readonly angles:Float64Array
  private readonly integral:Float64Array
  constructor(path:Way) {
    const points=path.points, d=this.distances=path.distances
    const a=this.angles=new Float64Array(d.length)
    const v=this.integral=new Float64Array(d.length)
    for (let i=1;i<d.length;i++) {
      const before=points[i-1], after=points[i]
      const previous=i>1?a[i-2]:0
      let delta=Math.atan2(after[0]-before[0],after[2]-before[2])-previous
      if (i>1 && i+1<d.length && d[i]-d[i-1]<1.5 && Math.cos(delta)<-.5) {
        // A tiny retraced segment between two aligned spans can look like
        // a complete revolution when unwrapped. Ignore only that direction
        // spike. Keep all exported route positions and distances intact.
        const next=points[i+1]
        const onward=Math.atan2(next[0]-after[0],next[2]-after[2])-previous
        if (Math.cos(onward)>.42 && Math.cos(onward-delta)<-.5) {
          delta=Math.atan2(Math.sin(onward),Math.cos(onward))*.5
        }
      }
      a[i-1]=d[i]===d[i-1]?previous:previous+Math.atan2(Math.sin(delta),Math.cos(delta))
      v[i]=v[i-1]+a[i-1]*(d[i]-d[i-1])
    }
  }
  at(d:number) {
    let lo=0,hi=this.distances.length-1
    while (hi-lo>1) {
      const mid=(hi+lo)>>1
      if (this.distances[mid]<=d) lo=mid
      else hi=mid
    }
    return this.integral[lo]+(d-this.distances[lo])*this.angles[lo]
  }
}

/** Distances are measured in the horizontal plane, as in the resort navigator.
 * Positive cross-track distance is to the skier's right. The baked passages
 * in Yunding use the opposite convention, converted only here. */
export class Trail {
  readonly path:Way
  readonly width:number
  readonly length:number
  readonly run:Run
  readonly ground:HeightField
  private turns?:Turns
  constructor(run:Run, path:Way, ground:HeightField) {
    this.run = run
    this.path = path
    this.length = path.length
    this.ground = ground
    const narrow = run.id==='AE'?1.32:run.id==='HP'?10.8:run.id==='MO'||run.id==='ZP'?4.3:19
    this.width = Math.min(narrow,clamp(.408*run.corridor,2.4,19))
  }

  /* The end of a passage can feed another one. Blend in authored order. */
  centre(d:number) {
    let bias = 0
    if (this.run.passages) for (const [a,b,shift,,fade] of this.run.passages) {
      const k = ease(1 + Math.min(d-a,b-d)/Math.max(.1,fade))
      bias = mix(bias,-shift,k)
    }
    return bias
  }
  room(d:number) {
    let width = this.width
    if (this.run.passages) for (const [a,b,,scale,fade] of this.run.passages) {
      const k = ease(1 + Math.min(d-a,b-d)/Math.max(.1,fade))
      width = mix(width,this.width*Math.max(scale,.37),k)
    }
    return width
  }
  private direction(d:number,out:Vector3,span:number) {
    const lo=clamp(d-span,0,this.length), hi=clamp(d+span,0,this.length)
    this.path.get(lo,probeA)
    this.path.get(hi,probeB)
    out.subVectors(probeB,probeA).setY(0)
    const length=Math.max(.0001,hi-lo)
    const chord=out.length()
    const ratio=chord/length
    if (ratio>.95) {
      out.multiplyScalar(1/chord)
      return 1
    }
    const angles=this.turns??=new Turns(this.path)
    const average=(angles.at(hi)-angles.at(lo))/length
    const delta=Math.atan2(out.x,out.z)-average
    const t=average+Math.atan2(Math.sin(delta),Math.cos(delta))*ease((ratio-.43)/.52)
    out.set(Math.sin(t),0,Math.cos(t))
    return .38+.62*ease((ratio-.08)/.87)
  }
  heading(d:number,out:Vector3,span=6) {
    this.direction(d,out,span)
    return out
  }
  sample(d:number,x:number,out:Vector3) {
    const p = this.path.get(d,out)
    const a=(this.centre(d)+x)*this.direction(d,frame,6)
    p.x-=a*frame.z
    p.z+=a*frame.x
    p.y = this.ground.at(p.x,p.z,p.y)
    return p
  }
  /** A short centred baseline for physics, unaffected by isolated mesh seams. */
  grade(d:number) {
    this.path.get(d-7,probeA)
    this.path.get(d+7,probeB)
    return clamp((probeA.y-probeB.y)/Math.max(1,Math.min(7,d)+Math.min(7,this.length-d)),-.55,1.55)
  }
}

export function raceRun(atlas:Atlas,net:Network,desired:string) {
  const original = atlas.routes.find(r=>r.id===desired)
  if (original && net.length(original.id)>=raceDistance) return original
  const choices = atlas.routes.filter(r=>net.length(r.id)>=raceDistance)
  return choices.find(r=>r.level===original?.level) ??
    choices.find(r=>r.level==='intermediate') ?? choices[0] ??
    [...atlas.routes].sort((a,b)=>net.length(b.id)-net.length(a.id))[0]
}

export interface Gate {
  s:number
  d:number
  lap:number
  x:number
  half:number
  mark:'pending'|'hit'|'miss'
  split?:{time:number; offset:number; speed:number; points:number; centre:boolean}
}

/** Keep the flag planes outside authored jumps. A dynamic program chooses
 * the least change to the ordinary course while retaining at least 33 m
 * from gate to gate, even when a user starts partway down the park. */
function stations(start:number,jumps:readonly Jump[]) {
  const standard=Array.from({length:gateCount},(_,i)=>45+59*i)
  if (!jumps.length) return standard
  const limit=raceDistance-14
  const from=standard.map(()=>new Int16Array(limit+1))
  let last=new Float64Array(limit+1)
  for (let i=0;i<gateCount;i++) {
    let best=-1
    const cost=new Float64Array(limit+1).fill(Infinity)
    for (let s=24;s<=limit;s++) {
      const older=s-33
      if (i>0 && older>=24 && (best<0 || last[older]<last[best])) best=older
      if (i>0 && (best<0 || !Number.isFinite(last[best]))) continue
      if (jumps.some(j=>start+s>j.d-10 && start+s<j.d+j.landing+15)) continue
      cost[s]=(s-standard[i])**2+(i?last[best]:0)
      from[i][s]=best
    }
    last=cost
  }
  const score=Math.min(...last)
  if (!Number.isFinite(score)) return standard
  let station=last.indexOf(score)
  for (let i=gateCount-1;i>=0;i--) {
    standard[i]=station
    station=from[i][station]
  }
  return standard
}

export class Slalom {
  readonly gates:Gate[]=[]
  readonly start:number
  readonly length:number
  readonly distance:number
  readonly laps:number
  readonly speedLimit:number
  index=0
  hits=0
  combo=0
  bestCombo=0
  points=0
  constructor(trail:Trail,fraction=0,jumps:readonly Jump[]=[]) {
    this.length=trail.length
    // Two gates per lap on the shortest practice slopes. This avoids dozens
    // of abrupt cuts back to the top for tiny indoor and training runs.
    this.distance=trail.length<100?trail.length*4:raceDistance
    this.laps=Math.ceil(this.distance/this.length-1e-7)
    this.speedLimit=trail.length<100?clamp(trail.length/6,2.25,14):Infinity
    this.start=clamp(fraction*trail.length,0,Math.max(0,trail.length-this.distance))
    // The opening gate helps players calibrate. Following turns require
    // steering across the fall line. A narrower piste uses a smaller course.
    const pattern=[0,.46,-.54,.19,.64,-.59,.36,-.31]
    const course=stations(this.start,jumps)
    for(let i=0;i<gateCount;i++){
      const mini=this.distance<raceDistance
      let s=mini?(Math.floor(i/2)+(i%2?.74:.31))*this.length:course[i]
      // A pole exactly at the start of a new lap gives no time to steer.
      if (!mini && this.laps>1) {
        const edge=Math.round(s/this.length)*this.length
        if (Math.abs(s-edge)<16) s=edge-16
      }
      const station=this.start+s
      const lap=Math.floor(station/this.length)
      const d=station-lap*this.length
      const width=Math.min(12,trail.room(d),mini?Math.max(1.8,trail.length*.10):Infinity)
      const half=Math.min(Math.max(mini?.92:1.05,.285*width),3.4,width*(mini?.47:.51))
      const j=jumps.findIndex(j=>d>j.d-49 && d<j.d+j.landing+32)
      // The takeoff and landing gates share one approach lane.
      const lane=j<0?pattern[i]:j%2?-.19:.19
      const x=clamp(lane*width,half-width,width-half)
      this.gates.push({s,d,lap,x,half,mark:'pending'})
    }
  }

  get next():Gate|undefined { return this.gates[this.index] }
  get medal():Medal {
    return this.hits===gateCount?'gold':this.hits>=6?'silver':this.hits>=4?'bronze':'none'
  }

  /** Use the actual crossing of the gate plane, not the last rendered frame. */
  cross(from:number,to:number,x0:number,x1:number,speed:number,clock=0,dt=0) {
    const gate=this.next
    if (!gate || gate.s>to || from>gate.s) return
    const k=clamp((gate.s-from)/Math.max(.00001,to-from))
    const x=mix(x0,x1,k)
    const error=Math.abs(x-gate.x)
    const time=Math.max(0,clock-dt*(1-k))
    this.index++
    if (error>gate.half) {
      gate.mark='miss'
      gate.split={time,offset:x-gate.x,speed,points:0,centre:false}
      this.combo=0
      return {gate,points:0,centre:false}
    }
    gate.mark='hit'
    this.hits++
    this.bestCombo=Math.max(this.bestCombo,++this.combo)
    const centre=error<gate.half*.35
    const points=100+25*(this.combo-1)+Math.round(2.5*speed)+(centre?40:0)
    gate.split={time,offset:x-gate.x,speed,points,centre}
    this.points+=points
    return {gate,points,centre}
  }
}
