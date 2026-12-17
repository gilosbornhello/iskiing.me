import { Vector3 } from 'three'
import type { Atlas } from '../data/resorts'
import { clamp } from '../scene/field'
import { Rider, riderCount } from '../scene/motion'
import type { Skater } from './dynamics'
import type { Steering } from './types'

const dt=.12, steps=12
const point=new Vector3()
const turns=[0,-.24,.24,-.48,.48,-.72,.72,-.94,.94]
const stops=[0,-.31,.31,-.67,.67]
const square=(n:number)=>n*n

interface Track {
  pos:Vector3[]
  visible:boolean[]
  dx:number
  dy:number
  dz:number
}

/** An intersecting piste can begin in the middle of our descent. A distant
 * skier about to finish it will re-enter here before the next turn. Include
 * the new lap in the prediction, without treating the wrap as a traverse. */
export function joining(rider:Rider,p:Vector3,seconds:number){
  if((1-rider.progress)*rider.distance>seconds*40)return false
  const [x,y,z]=rider.path.points[0]
  return (x-p.x)**2+(z-p.z)**2+(y-p.y)**2<60**2&&
    rider.timeAt(1)-rider.timeAt(rider.progress)<seconds
}

/** Traffic.drawRider hides skiers sharing the competition area. Also
 * exclude the tiny models fading into and out of a route at its ends. */
export function onSnow(hero:Rider,guest:Rider) {
  return !(hero.name==='PGS'&&(guest.name==='6B'||guest.name==='6C') ||
    hero.name==='SS'&&guest.name==='6D' ||
    hero.cross&&(guest.name==='6A'||guest.cross&&guest.name!==hero.name) ||
    Math.min(guest.progress,1-guest.progress)*guest.distance<Math.min(3.4,.18*guest.distance))
}

/** Cruise has the same edges, grip and collision rules as manual steering.
 * When another skier approaches, run their actual carve clock on a copy.
 * Score several short, reachable arcs and brake if both sides are blocked.
 * No live NPC, race clock or replay buffer is changed by a prediction. */
export class Overtake {
  private readonly atlas:Atlas
  private readonly probes=new WeakMap<Rider,Rider>()
  private readonly tracks:Track[]=[]
  private count=0
  private next=0
  private hero?:Rider
  private cached?:Steering

  constructor(atlas:Atlas) { this.atlas=atlas }

  private predict(hero:Rider,nearby:readonly Rider[]) {
    this.count=0
    const p=hero.pos
    for (const other of nearby) {
      if (other===hero) continue
      if ((other.pos.distanceToSquared(p)>31**2||Math.abs(other.pos.y-p.y)>15)&&!joining(other,p,steps*dt)) continue
      let probe=this.probes.get(other)
      if (!probe) {
        const n=riderCount(other.run,other.path)
        probe=new Rider(other.run,other.path,other.line+(n-1)*.5,n,other.height,this.atlas)
        this.probes.set(other,probe)
      }
      probe.progress=other.progress
      const track=this.tracks[this.count++]??={pos:Array.from({length:steps+1},()=>new Vector3()),
        visible:[],dx:0,dy:0,dz:0}
      track.pos[0].copy(other.pos)
      track.visible[0]=onSnow(hero,other)
      for (let i=1;i<=steps;i++) {
        probe.advance(dt)
        track.pos[i].copy(probe.pos)
        track.visible[i]=onSnow(hero,probe) && probe.air<1.1
      }
    }
  }

  private risk(s:Skater,turn:number,push:number,brake:number) {
    const p=s.rider.pos
    for (let j=0;j<this.count;j++) {
      const track=this.tracks[j], o=track.pos[0]
      track.dx=o.x-p.x; track.dy=o.y-p.y; track.dz=o.z-p.z
    }
    const board=s.rider.board
    const response=1-Math.exp(-dt*(board?5.25:6.55))
    let d=s.d, x=s.x, speed=s.speed, yaw=s.steeringAngle, risk=0
    const h=Math.hypot(1,s.grade)
    const force=9.81*s.grade/h
    const drag=(board?.0122:.0112)*(1-.52*push)
    for (let i=1;i<=steps;i++) {
      const torque=turn*(board?.765:.72)*(1-.28*brake)*clamp(1.7-i*.12)
      const old=yaw
      yaw+=(torque-yaw)*response
      const mid=.5*(old+yaw)
      const accel=force*Math.cos(mid)-.42-drag*speed*speed-Math.abs(mid)*speed*.135+
        push*3.45-brake*(10.3+.28*speed)
      const travel=Math.max(0,(speed+.5*accel*dt)*dt/h)
      speed=Math.max(0,speed+dt*accel)
      d=Math.min(s.trail.length,d+Math.cos(mid)*travel)
      x+=Math.sin(mid)*travel
      const margin=s.trail.room(d)-Math.abs(x)
      if (margin<0) return 40+Math.abs(margin)
      if (margin<.85) risk=Math.max(risk,3*square(.85-margin))
      s.surface(d,x,point)
      point.y+=.072
      for (let j=0;j<this.count;j++) {
        const track=this.tracks[j], v=track.pos[i]
        const a=track.dx,b=track.dy,c=track.dz
        track.dx=v.x-point.x; track.dy=v.y-point.y; track.dz=v.z-point.z
        if (!track.visible[i] || !track.visible[i-1]) continue
        // Closest point between samples. Fast crossings may occur entirely
        // between two poses, particularly on a traverse.
        const dx=track.dx-a, dy=track.dy-b, dz=track.dz-c
        if (dx*dx+dz*dz>100) continue // a looped skier reappeared uphill
        const t=clamp(-(a*dx+c*dz)/(dx*dx+dz*dz+.000001))
        const distance2=square(a+t*dx)+square(c+t*dz)+.18*square(b+t*dy)
        if (distance2<2.42**2) {
          const approach=square(2.42-Math.sqrt(distance2))
          risk=Math.max(risk,approach*(6-.36*i))
        }
      }
      if (d>=s.trail.length) break
    }
    return risk
  }

  steer(s:Skater,base:Steering,nearby:readonly Rider[]):Steering {
    if (s.race || s.air || (s.pipe && (s.pipe.active || s.d<s.rider.plan)) || s.crashTime>0 || !nearby.length) {
      this.cached=undefined
      return base
    }
    if (this.hero===s.rider && s.clock<this.next) return this.cached??base
    this.hero=s.rider
    this.next=s.clock+.089
    const previous=this.cached?.turn??base.turn
    this.cached=undefined
    this.predict(s.rider,nearby)
    if (!this.count) return base
    let best=this.risk(s,base.turn,base.push,base.brake)
    if (best<.035) return base
    best+=.17*square(previous-base.turn)
    const tryArc=(turn:number,push:number,brake:number)=>{
      const cost=this.risk(s,turn,push,brake)+.39*square(turn-base.turn)+
        .17*square(turn-previous)+.73*square(brake-base.brake)
      if (cost>=best) return
      best=cost
      this.cached={turn,push,brake}
    }
    for (const turn of turns) tryArc(turn,base.push,base.brake)
    if (best>.2) for (const turn of stops) tryArc(turn,0,.69)
    if (best>1) tryArc(0,0,1)
    return this.cached??base
  }
}
