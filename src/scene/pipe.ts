import { clamp, ease, mix, tau } from './field'

// Cross-section motion. The approach and exit each follow the 82-degree transition,
// with kinetic and potential energy exchanged until the rider leaves the lip.
const gravity=9.81, height=7.2, lip=82*Math.PI/180, launch=8.65, count=128
const r=height/(1-Math.cos(lip)),flat=11-r*Math.sin(lip)
const bottomSpeed=Math.hypot(launch,Math.sqrt(2*gravity*height))
const flatTime=flat/bottomSpeed, flight=2*launch/gravity
const times=new Float64Array(count+1)
times[0]=flatTime
const angleStep=lip/count
for(let i=1;i<=count;i++){
  const speed=Math.sqrt(launch*launch+2*gravity*r*(Math.cos(angleStep*(i-.5))-Math.cos(lip)))
  times[i]=times[i-1]+r*angleStep/speed
}
const wallTime=times[count]
const period=2*wallTime+flight
const wallCount=6

/** A traversal at constant axial speed fits all six aerials between entry and runout. */
export const pipeSpeed=(plan:number)=>plan/(wallCount*period)

export class PipeSample {
  offset=0
  height=0
  air=0
  spin=0
  angle=0
  sample(d:number,plan:number){
    const u=d-20
    const speed=pipeSpeed(plan)
    this.height=this.air=this.spin=this.angle=0
    if(u<=0||u>=plan) {
      // Swoop into the first wall from the flat without an instantaneous side-step.
      const s=clamp(Math.abs(u<0?u:u-plan)/12)
      this.offset=(u<0?-1:1)*12*bottomSpeed/speed*s*(1-s)**2
      return
    }
    const time=u/speed
    const wall=Math.floor(time/period)
    const sign=wall%2?-1:1
    const local=time-wall*period
    const t=Math.min(local,period-local)
    if(t<flatTime) {
      this.offset=sign*bottomSpeed*t
      return
    }
    if(t>=wallTime) {
      const f=clamp((local-wallTime)/flight)
      this.height=height
      this.air=gravity*.5*flight*flight*f*(1-f)
      this.offset=sign*(11+this.air/Math.tan(lip))
      this.spin=sign*tau*ease(f)
      this.angle=sign*lip*(1-ease(2*Math.min(f,1-f)))
      return
    }
    let lo=0,hi=count
    while(lo<hi-1){
      const mid=(lo+hi)>>1
      if(times[mid]>t)hi=mid
      else lo=mid
    }
    const angle=angleStep*mix(lo,hi,(t-times[lo])/(times[hi]-times[lo]))
    this.offset=sign*(flat+r*Math.sin(angle))
    this.angle=sign*angle
    this.height=r*(1-Math.cos(angle))
  }
}
