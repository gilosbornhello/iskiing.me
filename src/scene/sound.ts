import { clamp, ease } from './field'
import type { Guest } from './traffic'

/** Physical controls for both the real-time Web Audio synth and the two offline
 * mixes. Each pair of small rollers occupies a little of the rope's arc. */
export function sheaveResponse(s:number,towers:readonly number[]) {
  let volume=0
  for(const centre of towers){
    const d=Math.abs(s-centre)
    if(d>1.84)continue
    const nearest=Math.min(Math.abs(d-.31),Math.abs(d-.93))
    volume=Math.max(volume,Math.exp(-Math.pow(nearest/.145,2)))
  }
  return volume
}

export class ContactSound {
  edge=0
  landing=0
  pan=0
  speed=0
  drive=0
  pulley=0
  private airborne=0
  private last=0
  private subject:Guest|null=null

  sample(g:Guest|null,dt:number) {
    const same=g===this.subject
    this.subject=g
    this.edge=this.pan=this.speed=this.drive=this.pulley=0
    if(!g || 'lift' in g) {
      this.airborne=this.landing=0
      if(g){
        this.drive=g.speed/4.8
        this.pulley=sheaveResponse(g.path.length*g.progress,g.lift.sheaves||[])
      }
      return
    }
    const s=g.distance*g.progress
    if(!same||Math.abs(s-this.last)>Math.max(2,32*dt)){
      this.airborne=this.landing=0
    }
    this.last=s
    this.speed=clamp(g.measuredSpeed/14,.15,1.2)
    const bend=g.name==='HP'?g.direction.x*g.forward.z-g.direction.z*g.forward.x:g.roll
    this.pan=clamp(bend*1.8,-.62,.62)
    const carve=clamp(Math.abs(bend)*2.8+.22*Math.abs(Math.sin(g.phase)))
    this.edge=(.23+.67*carve*carve)*this.speed*(1-ease(g.air/.14))
    this.landing*=Math.exp(-7*dt)
    if(g.air>.05)this.airborne+=dt
    else {
      if(this.airborne>.12)this.landing=clamp(.33+this.airborne*.26)
      this.airborne=0
    }
  }
}
