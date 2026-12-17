import { clamp, loop, mix } from '../scene/field'
import { Carrier, Rider } from '../scene/motion'
import type { Atlas } from '../data/resorts'
import type { Traffic } from '../scene/traffic'
import type { Form, Skater } from './dynamics'

const rate=30, capacity=6*rate+3
const angle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t

/** A circular buffer of fixed-cadence poses, independent of display rate.
 * Playback gets a dedicated rider and never writes to the live run state. */
class Sample {
  readonly data=new Float64Array(30)
  suit=''
  segment?:Skater
  save(s:Skater,suit:string,time:number) {
    const r=s.rider, d=this.data
    this.segment=s
    this.suit=suit
    d[0]=time
    r.pos.toArray(d,1)
    r.direction.toArray(d,4)
    r.forward.toArray(d,7)
    r.normal.toArray(d,10)
    d[13]=r.progress
    d[14]=r.phase
    d[15]=r.roll
    d[16]=r.spin
    d[17]=r.flip
    d[18]=r.air
    d[19]=r.measuredSpeed
    d[20]=Number(r.board)
    d[21]=s.form.tuck
    d[22]=s.form.brake
    d[23]=s.form.grab
    d[24]=s.form.crash
    d[25]=s.form.catch
    d[26]=s.lap
    d[27]=s.s
    d[28]=s.x
  }
}

export class Replay {
  private readonly buffer=Array.from({length:capacity},()=>new Sample())
  private readonly pose=new Float64Array(30)
  private readonly traffic:Traffic
  private readonly atlas:Atlas
  private readonly original:number[]=[]
  private head=0
  private count=0
  private last=-1
  private subject?:Skater
  private baseline=0
  private readonly doubles=new WeakMap<Skater,Rider>()
  private start=0
  private offset=0
  private readonly keys:Sample[]=[]
  shadow?:Rider
  segment?:Skater
  form:Form={tuck:0,brake:0,grab:0,crash:0,catch:0}
  suit=''
  elapsed=0
  duration=0
  speed=.65
  playing=false
  lap=0
  distance=0

  constructor(traffic:Traffic,atlas:Atlas) {
    this.traffic=traffic
    this.atlas=atlas
  }
  get available() { return this.count>=7 }
  get length() { return Math.min(6,Math.max(0,this.last)) }
  get progress() { return this.duration?this.elapsed/this.duration:0 }
  get time() { return this.start+this.elapsed }

  clear() {
    this.close()
    for (const sample of this.buffer) sample.segment=undefined
    this.keys.length=0
    this.count=this.head=0
    this.last=-1
    this.baseline=0
    this.subject=undefined
  }
  add(skier:Skater,suit:string,continuous=false) {
    if (this.subject!==skier) {
      if (continuous && this.subject) this.baseline+=this.subject.clock
      else this.clear()
      this.subject=skier
    }
    const time=this.baseline+skier.clock
    if (!skier.done && time-this.last+1e-7<1/rate) return
    if (time===this.last) return
    this.last=time
    this.buffer[this.head].save(skier,suit,time)
    this.head=(this.head+1)%capacity
    this.count=Math.min(this.count+1,capacity)
  }

  private actor(segment:Skater) {
    let shadow=this.doubles.get(segment)
    if (!shadow) {
      const r=segment.rider
      shadow=new Rider(r.run,r.path,0,1,r.height,this.atlas)
      this.doubles.set(segment,shadow)
    }
    this.segment=segment
    return this.shadow=shadow
  }

  begin() {
    if (!this.subject || !this.available || this.shadow) return false
    this.keys.length=0
    for (let i=0;i<this.count;i++) {
      this.keys.push(this.buffer[(this.head+capacity-this.count+i)%capacity])
    }
    this.start=Math.max(this.keys[0].data[0],this.last-6)
    this.duration=this.last-this.start
    this.actor(this.subject)
    this.original.length=0
    for (const guest of this.traffic.guests) this.original.push(guest.progress)
    this.offset=0
    this.playing=true
    this.seek(0)
    return true
  }

  update(dt:number) {
    if (!this.playing) return
    this.seek((this.elapsed+dt*this.speed)/this.duration)
    if (this.elapsed>=this.duration) this.playing=false
  }

  seek(fraction:number) {
    if (!this.shadow || !this.subject) return
    this.elapsed=clamp(fraction)*this.duration
    const t=this.start+this.elapsed
    let lo=0,hi=this.keys.length-1
    while (hi>lo+1) {
      const m=(lo+hi)>>1
      if (this.keys[m].data[0]<t) lo=m
      else hi=m
    }
    const a=this.keys[lo],b=this.keys[hi]
    const v=a.data,w=b.data,d=this.pose
    let k=clamp((t-v[0])/Math.max(.00001,w[0]-v[0]))
    if (v[26]!==w[26] || a.segment!==b.segment) k=k<.5?0:1
    const r=this.actor((k<.5?a:b).segment!)
    for (let i=0;i<d.length;i++) d[i]=mix(v[i],w[i],k)
    this.suit=k<.5?a.suit:b.suit
    r.pos.fromArray(d,1)
    r.direction.fromArray(d,4).normalize()
    r.forward.fromArray(d,7).normalize()
    r.normal.fromArray(d,10).normalize()
    r.progress=d[13]
    r.phase=d[14]
    r.roll=d[15]
    r.spin=angle(v[16],w[16],k)
    r.flip=angle(v[17],w[17],k)
    r.air=d[18]
    r.measuredSpeed=r.speed=d[19]
    r.equip(d[20]>.5?'board':'skis')
    this.form.tuck=d[21]
    this.form.brake=d[22]
    this.form.grab=d[23]
    this.form.crash=d[24]
    this.form.catch=d[25]
    this.lap=d[26]
    this.distance=d[27]
    const shift=t-this.baseline-this.subject.clock
    const dt=shift-this.offset
    if (dt) {
      for (const guest of this.traffic.guests) {
        if (guest instanceof Carrier) {
          guest.progress=loop(guest.progress+dt*guest.speed/guest.path.length)
          guest.advance(0)
        } else guest.shift(dt)
      }
      this.offset=shift
    }
  }

  close() {
    if (!this.shadow) return
    this.traffic.guests.forEach((guest,i)=>{
      if (!Number.isFinite(this.original[i])) return
      guest.progress=this.original[i]
      if (guest instanceof Carrier) guest.advance(0)
      else guest.pose()
    })
    this.segment=this.shadow=undefined
    this.elapsed=this.offset=0
    this.playing=false
  }
}
