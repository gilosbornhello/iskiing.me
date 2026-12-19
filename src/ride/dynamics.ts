import { Vector3 } from 'three'
import { t as translate } from '../i18n/core'
import type { Atlas, Jump } from '../data/resorts'
import { Way, clamp, ease, mix, tau } from '../scene/field'
import { Rider } from '../scene/motion'
import { Slalom, Trail } from './course'
import { demonstrate, type TechniqueName } from './technique'
import { Halfpipe } from './halfpipe'
import { onSnow } from './overtake'
import { trickNames, trickScores, type Action, type Equipment, type Steering, type Trick } from './types'

export type Cue = 'hit'|'centre'|'miss'|'jump'|'land'|'fall'|'edge'|'lift'|'finish'|'fork'
export type Notify = (message:string,cue:Cue,points?:number)=>void
export interface Form { tuck:number; grab:number; crash:number; brake:number; catch:number }

const gravity=9.81
const right=new Vector3(), anchor=new Vector3(), ahead=new Vector3(), before=new Vector3(), sample=new Vector3()
const follow=(a:number,b:number,hz:number,dt:number)=>mix(a,b,1-Math.exp(-dt*hz))
const sampleOffset=(p:Vector3,base:Vector3,lane:Vector3)=>
  ((p.x-base.x)*lane.x+(p.z-base.z)*lane.z)/Math.max(.01,lane.lengthSq())

/** A single downhill leg. Use fixed time steps even on slow GPUs so collision
 * planes, simultaneous keys, airborne motion and gate timing stay in sync. */
export class Skater {
  readonly trail:Trail
  readonly rider:Rider
  readonly race?:Slalom
  readonly pipe?:Halfpipe
  readonly start:number
  readonly limit:number
  readonly form:Form={tuck:0,grab:0,crash:0,brake:0,catch:0}
  readonly notify:Notify

  s=0
  x=0
  speed=0
  maxSpeed=0
  clock=0
  turns=0
  tricks=0
  falls=0
  style=0
  grade=0
  y=0
  airTime=0
  airLength=0
  crashTime=0
  landingTime=0
  clearance=0
  active?:Trick
  preferred:Action='auto'

  private lapDrop=0
  private heightAtStart:number
  private join?:{shift:Vector3; direction:Vector3; length:number}
  private yaw=0
  private lean=0
  private slide=0
  private edge=0
  private slip=1
  private jumpVy=0
  private jumpY=0
  private horizontal=0
  private sign=1
  private recovery=0
  private sinceTrick=-Infinity
  private lastShift=0
  private lastWarn=-Infinity
  private lastKicker?:Jump

  constructor(trail:Trail,atlas:Atlas,fraction:number,gear:Equipment,race:boolean,notify:Notify) {
    this.trail=trail
    this.notify=notify
    this.race=race?new Slalom(trail,fraction,atlas.jumps.filter(j=>j.route===trail.run.id)):undefined
    if (!race && trail.run.id==='HP' && atlas.pipePlan>0) this.pipe=new Halfpipe(atlas.pipePlan)
    this.start=this.race?.start ?? clamp(fraction)*trail.length
    this.limit=this.race?.distance??Math.max(0,trail.length-this.start)
    this.rider=new Rider(trail.run,new Way(trail.run.points),0,1,trail.ground,atlas)
    this.rider.equip(gear)
    this.heightAtStart=this.y=trail.sample(this.start,0,anchor).y
    this.grade=trail.grade(this.d)
    this.pose(0)
  }
  get lap() { return this.race?Math.floor((this.start+Math.min(this.s,this.limit-1e-6))/this.trail.length):0 }
  get d() { return clamp(this.start+this.s-this.lap*this.trail.length,0,this.trail.length) }
  get fraction() { return this.d/this.trail.length }
  get steeringAngle() { return this.yaw }
  get drop() { return this.lapDrop+Math.max(0,this.heightAtStart-this.y) }
  get score() { return Math.max(0,(this.race?.points??0)+this.style-40*this.falls) }
  get done() { return this.s+1e-6>=this.limit }
  get air() { return this.airLength>0 }
  get canJump() {
    if (this.pipe?.active) return !this.pipe.crossed
    return !this.air && this.crashTime<=0 && this.landingTime<.1 && this.limit-this.s>1
  }

  equip(gear:Equipment) { this.rider.equip(gear) }
  /** Project the skier's actual line across a close junction, preserving
   * momentum and stance. Ease out the small residual offset over the next
   * few metres so a centreline discrepancy does not teleport the skier. */
  connect(previous:Skater) {
    if (previous.air || previous.crashTime || previous.pipe?.active || this.s || this.race) return false
    const old=previous.rider
    const d=this.d
    const axis=this.trail.heading(d,ahead)
    right.set(-axis.z,0,axis.x)
    const source=previous.trail.heading(previous.d,before)
    const cosine=source.dot(axis)
    if (cosine<.35) return false
    const angle=Math.atan2(source.dot(right),cosine)
    const base=this.trail.sample(d,0,anchor)
    const lane=this.trail.sample(d,1,sample).sub(base).setY(0)
    const width=.78*this.trail.room(d)
    const x=clamp(sampleOffset(old.pos,base,lane),-width,width)
    const shift=old.pos.clone().sub(this.trail.sample(d,x,anchor)).setY(0)
    if (shift.lengthSq()>5.4**2) return false
    this.join={shift,direction:old.forward.clone(),length:10+shift.length()*2.6}
    this.x=x
    this.yaw=clamp(previous.yaw+angle,-.62,.62)
    this.lean=previous.lean
    this.slide=previous.slide
    this.edge=previous.edge
    this.grade=previous.grade
    this.rider.phase=old.phase
    this.heightAtStart=this.y=previous.y
    Object.assign(this.form,previous.form)
    this.pose(0)
    return true
  }
  surface(d:number,x:number,out:Vector3) {
    this.trail.sample(d,x,out)
    if (this.join && d<this.start+this.join.length) {
      out.addScaledVector(this.join.shift,ease(1-(d-this.start)/this.join.length))
      out.y=this.trail.ground.at(out.x,out.z,out.y)
    }
    return out
  }
  startGliding(speed=5.6) {
    if (this.speed<=0 && this.s===0) this.maxSpeed=this.speed=Math.min(this.race?.speedLimit??Infinity,clamp(speed,3.2,26))
  }
  jump(request:Action,input:Steering) {
    if (!this.canJump) return false
    const trick=request!=='auto'?request:Math.abs(input.turn)>.31?'spin':input.push>.3?'flip':'grab'
    if (this.pipe?.active) {
      this.pipe.trick=trick
      this.notify(translate('离沿时{trick}',{trick:translate(trickNames[trick])}),'jump')
      return true
    }
    this.launch(trick)
    return true
  }

  /** Fit rotation to a forward terrain probe. Vertical motion is integrated
   * independently, so steering into a bank can still cut a trick short. */
  private launch(trick:Trick|undefined,kicker?:Jump) {
    const r=this.rider, trail=this.trail
    this.active=trick
    this.sign=this.yaw<0?1:-1
    this.jumpY=this.y
    this.airTime=0
    this.horizontal=this.speed/Math.hypot(1,this.grade)
    if (kicker) {
      const over=this.surface(Math.min(this.d+kicker.landing,trail.length),this.x,sample)
      this.horizontal=kicker.vx ?? Math.max(this.horizontal,Math.min(13,kicker.landing/1.85))
      const t=kicker.landing/Math.max(this.horizontal,.5)
      this.jumpVy=(over.y-this.jumpY)/t+.5*gravity*t
      this.airLength=t
    } else {
      const up=(trick==='flip'?5.2:trick==='spin'?4.55:3.82)+Math.min(1.2,.055*this.speed)
      this.jumpVy=up-this.horizontal*this.grade
      const tMax=3.8
      let t=.04
      for (;t<tMax;t+=.04) {
        const d=Math.min(trail.length,this.d+this.horizontal*t*Math.cos(this.yaw))
        const width=trail.room(d)
        const x=clamp(this.x+this.horizontal*t*Math.sin(this.yaw),-width,width)
        const h=this.surface(d,x,sample).y
        if (this.jumpY+(this.jumpVy-.5*gravity*t)*t<=h) break
      }
      this.airLength=clamp(t-.02,.42,tMax)
    }
    r.air=.001
    this.notify(trick?trickNames[trick]:'腾空','jump')
  }

  private crash(message:string) {
    if (this.recovery>0 || this.crashTime>0) return
    this.falls++
    if (this.race) this.race.combo=0
    this.slip=Math.sign(this.x)||Math.sign(this.yaw)||1
    this.crashTime=1.28
    this.recovery=3.15
    this.speed*=.31
    this.yaw*=-.28
    this.notify(message,'fall')
  }

  /** A small proximity warning precedes contact. Jumping clears another rider. */
  avoid(others:readonly Rider[],cruise=false) {
    if (this.race || this.pipe?.active || this.recovery>0 || this.rider.air>.95 || this.speed<3.5 || this.s<9) return
    const p=this.rider.pos, f=this.rider.direction
    for (const other of others) {
      if (other===this.rider || other.air>1.1 || !onSnow(this.rider,other)) continue
      const dx=other.pos.x-p.x, dz=other.pos.z-p.z
      if (Math.abs(dx)>20 || Math.abs(dz)>20 || Math.abs(other.pos.y-p.y)>7) continue
      const range=dx*f.x+dz*f.z
      if (range<-.6 || range>Math.min(this.speed*1.22,19)) continue
      const side=Math.abs(dx*f.z-dz*f.x)
      if (side<.81 && dx*dx+dz*dz<1.08 && Math.abs(other.pos.y-p.y)<1.33) {
        this.crash('碰到雪友，调整重心')
        return
      }
      if (!cruise && range>1.2 && side<1.35 && this.clock-this.lastWarn>3.2 && this.speed>other.measuredSpeed+1) {
        this.lastWarn=this.clock
        this.notify('前方有雪友，转向避让','edge')
      }
    }
  }

  private touchdown(wall=false) {
    const t=this.airTime/this.airLength
    const trick=this.active
    this.active=undefined
    this.airTime=this.airLength=0
    this.rider.air=this.rider.spin=this.rider.flip=0
    this.landingTime=.42
    if (!wall && ((trick && trick!=='grab' && t<.74) || Math.abs(this.x)>this.trail.room(this.d)+.05)) {
      this.crash('落地失衡，起身继续')
      return
    }
    if (trick) {
      this.tricks++
      // No points for bouncing in place.
      const points=this.s-this.sinceTrick>=12 && this.speed>2 ? trickScores[trick]:0
      this.style+=points
      if (points) this.sinceTrick=this.s
      this.notify(translate('{trick} 落地',{trick:translate(trickNames[trick])}),'land',points)
    } else this.notify('平稳落地','land')
  }

  private flight(dt:number) {
    const t=this.airTime+=dt
    const h=this.jumpY+(this.jumpVy-.5*gravity*t)*t-this.y
    const r=this.rider
    if ((h<=.003 && t>.035) || this.done || t>4.5) {
      this.touchdown()
      return
    }
    r.air=Math.max(.002,h)
    const u=clamp(t/this.airLength)
    const fraction=ease((u-.045)/.885)
    r.flip=this.active==='flip'?tau*fraction:0
    r.spin=this.active==='spin'?this.sign*tau*fraction:0
    this.form.grab=this.active==='grab'?Math.pow(Math.sin(Math.PI*u),1.22):0
  }

  cruise(skill?:TechniqueName):Steering {
    if (skill) return demonstrate(skill,this)
    if (this.pipe) return {turn:clamp(-this.x*.16,-.55,.55),push:this.speed<12?.45:0,brake:0,pipe:true}
    const target=Math.sin(this.s*.067)*Math.min(this.trail.room(this.d)*.38,4)
    const turn=clamp((target-this.x)*.13-.85*this.yaw,-.62,.62)
    return {turn,push:this.speed<10?.46:0,brake:this.speed>15?.23:0}
  }

  step(dt:number,input:Steering) {
    if (this.done || dt<=0) return
    const currentLap=this.lap, was=this.d, from=this.s, x0=this.x
    const trail=this.trail, r=this.rider
    this.clock+=dt
    this.recovery=Math.max(0,this.recovery-dt)
    this.crashTime=Math.max(0,this.crashTime-dt)
    this.landingTime=Math.max(0,this.landingTime-dt)
    const recovering=this.crashTime>0
    if (this.pipe && !recovering) {
      if (!this.air && !this.pipe.active) {
        this.pipe.enter(this.d,this.x,this.speed,input)
        if (this.pipe.active && this.preferred!=='auto') this.pipe.trick=this.preferred
      }
      if (this.pipe.active) {
        this.wall(dt,input,this.pipe)
        return
      }
    }
    const push=recovering?0:input.push
    const brake=recovering?1:input.brake
    const turn=recovering?-.33*this.slip:input.turn
    if (!this.air) {
      // Gravity projected along the fall line, rolling friction, carving
      // losses, quadratic drag and an active snowplough / heel-side stop.
      this.grade=follow(this.grade,trail.grade(was),6.5,dt)
      const slope=gravity*this.grade/Math.hypot(1,this.grade)
      const low=1-ease((this.speed-2.3)/5)
      const pushOff=low*(1.8+Math.max(0,-slope))*(1-brake)
      const drag=(r.board?.0122:.0112)*(1-.52*push)
      const losses=.42+drag*this.speed*this.speed+Math.abs(this.yaw)*this.speed*.135
      const drive=slope*Math.cos(this.yaw)+pushOff+push*(3.45+low)-losses-brake*(10.3+.28*this.speed)
      this.speed=clamp(this.speed+dt*drive,0,Math.min(this.race?.speedLimit??Infinity,r.board?31.2:32.6))
      const steering=turn*(r.board?.765:.72)*(1-.28*brake)
      this.yaw=follow(this.yaw,steering,r.board?5.25:6.55,dt)
      this.lean=follow(this.lean,turn,6.2,dt)
      this.slide=follow(this.slide,recovering?0:input.slide??0,9,dt)
      const power=.15*ease((this.speed-9)/6)*push
      const bank=-(r.board?.53+power:.47+power)*this.lean*ease(this.speed/4.7)
      this.edge=follow(this.edge,recovering?0:input.bank??bank,14,dt)
      this.horizontal=this.speed/Math.hypot(1,this.grade)
      if (Math.abs(this.lean)>.56 && Math.sign(this.lean)!==this.lastShift) {
        this.lastShift=Math.sign(this.lean)
        this.turns++
      }
    }
    const increment=this.horizontal*dt
    this.s=Math.min(this.limit,this.s+Math.cos(this.yaw)*increment)
    const d=this.d, width=trail.room(d)
    this.x+=Math.sin(this.yaw)*increment
    if (currentLap!==this.lap) {
      this.lapDrop=this.drop
      this.x=this.yaw=0
      this.lastKicker=undefined
      this.airLength=this.airTime=r.air=r.spin=r.flip=0
      this.active=undefined
      this.notify(translate('第 {lap} / {total} 圈',{lap:this.lap+1,total:this.race!.laps}),'fork')
    }
    if (Math.abs(this.x)>width) {
      const side=Math.sign(this.x)
      this.x=width*side
      if (turn*side>.6 && this.speed>8.2 && !this.air && Math.abs(this.yaw)>.38) {
        this.crash('冲到道边，收板起身')
      } else {
        this.yaw=-.15*side
        this.speed*=Math.exp(-dt*5)
        if (this.clock-this.lastWarn>2 && this.recovery<=0) {
          this.lastWarn=this.clock
          this.notify('接近道边，向内转弯','edge')
        }
      }
    }
    this.clearance=width-Math.abs(this.x)
    this.y=this.surface(d,this.x,anchor).y
    this.maxSpeed=Math.max(this.maxSpeed,this.speed)
    this.form.tuck=follow(this.form.tuck,recovering?0:input.tuck??push,7,dt)
    this.form.brake=follow(this.form.brake,brake,8,dt)
    this.form.crash=this.slip*ease((1.28-this.crashTime)/.24)*ease(this.crashTime/.48)
    this.form.catch=ease(this.landingTime/.42)
    this.form.grab=0
    if (this.air) this.flight(dt)
    else if (!recovering && !this.done) {
      for (const j of r.jumpList) {
        if (j===this.lastKicker || was>j.d || d<j.d || this.speed<3) continue
        this.lastKicker=j
        this.launch(this.preferred!=='auto'?this.preferred:r.name==='AE'?'flip':r.name==='SS'?'spin':undefined,j)
        break
      }
    }
    const result=this.race?.cross(from,this.s,x0,this.x,this.speed,this.clock,dt)
    if (result) {
      if (result.points) this.notify(result.centre?'压中门心':'穿过旗门',result.centre?'centre':'hit',result.points)
      else this.notify('漏过一门','miss')
    }
    this.pose(dt)
  }

  private wall(dt:number,input:Steering,w:Halfpipe) {
    const r=this.rider,trail=this.trail
    this.s=Math.min(this.limit,this.s+w.advance(dt))
    this.x=w.offset
    this.grade=trail.grade(this.d)
    this.speed=w.velocity
    this.maxSpeed=Math.max(this.maxSpeed,this.speed)
    this.y=trail.sample(this.d,0,anchor).y+w.height
    this.clearance=11-Math.abs(this.x)
    this.form.tuck=follow(this.form.tuck,w.air>0?.18:.27+.19*input.push,7,dt)
    this.form.brake=follow(this.form.brake,0,8,dt)
    this.form.grab=this.form.crash=0
    this.form.catch=ease(this.landingTime/.42)
    if (w.air>0) {
      if (!this.air) {
        this.active=w.trick
        this.airLength=1
        this.notify(trickNames[w.trick],'jump')
      }
      this.airTime+=dt
      r.air=w.air
      r.spin=w.trick==='spin'?-tau*w.rotation*w.side:0
      r.flip=w.trick==='flip'?tau*w.rotation:0
      this.form.grab=w.trick==='grab'?Math.sin(Math.PI*w.rotation):0
    } else if (this.air) this.touchdown(true)
    trail.heading(this.d,r.forward)
    right.set(-r.forward.z,0,r.forward.x)
    r.pos.copy(anchor).addScaledVector(right,this.x)
    r.pos.y=this.y+r.air+.072
    const ca=Math.cos(w.angle),sa=Math.sin(w.angle)
    r.normal.copy(r.forward).multiplyScalar(this.grade*ca).addScaledVector(right,-sa).setY(ca).normalize()
    r.direction.copy(r.forward).multiplyScalar(w.axial).addScaledVector(right,w.across)
    r.direction.y=-this.grade*w.axial+w.across*Math.tan(w.angle)
    r.direction.normalize()
    r.forward.y=-this.grade
    r.forward.normalize()
    r.phase+=dt*(1.28+.17*this.speed)
    r.roll=-w.side*.04
    r.progress=this.fraction
    r.speed=r.measuredSpeed=this.speed
    if (w.end) {
      this.yaw=input.pipe?0:-w.side*.54
      this.edge=this.lean=0
    }
  }

  /** Orient the edges to the actual snow triangles. The head follows a
   * longer baseline so the helmet view remains steady above small moguls. */
  private pose(dt:number) {
    const t=this.trail, d=this.d, r=this.rider
    const p=this.surface(d,this.x,r.pos)
    const h=p.y
    p.y+=r.air+.072
    const k=this.air?ease(r.air/.8):0
    const field=t.ground, step=.56
    const dx=field.at(p.x-step,p.z,h)-field.at(p.x+step,p.z,h)
    const dz=field.at(p.x,p.z-step,h)-field.at(p.x,p.z+step,h)
    r.normal.set(dx*(1-k),2*step,dz*(1-k)).normalize()
    t.path.get(d-10,before)
    t.path.get(d+19,ahead)
    r.forward.subVectors(ahead,before)
    const span=Math.min(10,d)+Math.min(19,t.length-d)
    if (Math.hypot(r.forward.x,r.forward.z)<span*.94) {
      t.heading(d+4.5,r.forward,14.5)
      r.forward.y=(ahead.y-before.y)/Math.max(.01,span)
    }
    r.forward.normalize()
    if (this.join) {
      if (d>=this.start+this.join.length) this.join=undefined
      else r.forward.lerp(this.join.direction,ease(1-(d-this.start)/this.join.length)).normalize()
    }
    t.heading(d,r.direction)
    right.set(-r.direction.z,0,r.direction.x)
    const brake=this.form.brake*(r.board?.64:.33)*ease(this.speed/5)
    const yaw=mix(this.yaw+(this.yaw<-.09?-1:1)*brake,this.slide,ease(this.slide/1.2))
    r.direction.multiplyScalar(Math.cos(yaw)).addScaledVector(right,Math.sin(yaw))
    const vertical=-(r.direction.x*r.normal.x+r.direction.z*r.normal.z)/r.normal.y
    r.direction.y=clamp(mix(vertical,-.45*this.grade,k),-1.72,1.42)
    r.direction.normalize()
    r.phase+=dt*(1.28+.17*this.speed)
    r.roll=this.edge*(1-k)-brake*.16
    r.progress=this.fraction
    r.speed=r.measuredSpeed=this.speed
  }
}
