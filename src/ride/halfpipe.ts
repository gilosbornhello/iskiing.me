import { clamp, tau } from '../scene/field'
import { PipeSample, pipeSpeed } from '../scene/pipe'
import type { Steering, Trick } from './types'

/** A wall hit uses the resort's analytic transition curve. Entering from
 * a manual traverse preserves the lateral station. On return to the floor,
 * free steering takes over. A cruise can chain all six opposing walls. */
export class Halfpipe {
  private readonly plan:number
  private readonly before=new PipeSample()
  private readonly after=new PipeSample()
  private readonly pose=new PipeSample()
  private readonly width:number
  private station=0
  readonly axial:number
  side=1
  active=false
  crossed=false
  across=0
  velocity=0
  rise=0
  trick:Trick='spin'
  count=0

  constructor(plan:number) {
    this.plan=plan
    this.width=plan/6
    this.axial=pipeSpeed(plan)
  }
  get angle() {return this.side*this.pose.angle}
  get offset() {return this.side*this.pose.offset}
  get height() {return this.pose.height}
  get air() {return this.pose.air}
  get rotation() {return Math.abs(this.pose.spin)/tau}
  get end() {return this.station>=this.width-1e-6}

  enter(d:number,x:number,speed:number,input:Steering) {
    if (this.active || input.brake>.3 || d<20 || d>=20+this.plan-20) return
    const fromCruise=!!input.pipe && Math.abs(x)<.8
    if (!fromCruise && (speed<8.3 || input.turn*x<1.75 || Math.abs(x)<2.55 || Math.abs(x)>9.8)) return
    this.side=fromCruise?-this.side:Math.sign(x)
    let a=0,b=this.width*.245
    const range=fromCruise?0:Math.abs(x)
    for (let i=0;i<15;i++) {
      const mid=.5*(a+b)
      this.before.sample(20+mid,this.plan)
      if (this.before.offset<range) a=mid
      else b=mid
    }
    if (d+this.width-a>20+this.plan+.34) return
    this.station=a
    this.trick=fromCruise?(['spin','grab','flip'] as const)[this.count%3]:'spin'
    this.active=true
    this.crossed=false
  }

  advance(dt:number) {
    const start=this.station
    this.station=Math.min(this.width,this.station+dt*this.axial)
    const d=20+this.station
    this.pose.sample(d,this.plan)
    this.before.sample(d-.035,this.plan)
    this.after.sample(d+.035,this.plan)
    const k=this.axial/.07
    this.across=this.side*(this.after.offset-this.before.offset)*k
    this.rise=(this.after.height+this.after.air-this.before.height-this.before.air)*k
    this.velocity=Math.hypot(this.axial,this.across,this.rise)
    if (this.air>0) this.crossed=true
    if (this.end) { this.count++; this.active=false }
    return clamp(this.station-start,0,dt*this.axial)
  }
}
