import type { Vector } from '../data/resorts'
import { clamp, ease, mix } from '../scene/field'
import type { Slope } from './payload'

/** An indoor DEM often measures the street or the roof, not the snow. Lay a
 * clearly simulated pitch under the surveyed plan without editing source data. */
export class IndoorPlan {
  readonly yaw:number
  readonly first:number
  readonly last:number
  readonly left:number
  readonly right:number
  readonly grade:number
  private readonly x:number
  private readonly z:number
  private readonly nx:number
  private readonly nz:number
  private readonly base:number

  constructor(paths:Slope[]){
    const longest=paths.reduce((a,b)=>a.ground>=b.ground?a:b)
    const start=longest.points[0],end=longest.points.at(-1)!
    this.x=start[0]
    this.z=start[2]
    const dx=end[0]-start[0],dz=end[2]-start[2]
    this.yaw=Math.atan2(dx,dz)
    this.nx=Math.sin(this.yaw)
    this.nz=Math.cos(this.yaw)
    let first=Infinity,last=-Infinity,left=Infinity,right=-Infinity,base=Infinity
    for(const p of paths)for(const [x,y,z] of p.points){
      const d=this.along(x,z),c=this.across(x,z)
      first=Math.min(first,d);last=Math.max(last,d)
      left=Math.min(left,c);right=Math.max(right,c)
      base=Math.min(base,y)
    }
    this.first=first-27
    this.last=last+32
    this.left=left-21
    this.right=right+21
    this.base=base
    const grade=(start[1]-end[1])/Math.max(1,last-first)
    this.grade=grade>.075&&grade<.27?grade:.167
  }

  along(x:number,z:number){return (x-this.x)*this.nx+(z-this.z)*this.nz}
  across(x:number,z:number){return (x-this.x)*this.nz-(z-this.z)*this.nx}
  snow(along:number){return this.base+(this.last-18-along)*this.grade}

  elevation(x:number,z:number,outside:number){
    const d=this.along(x,z),c=this.across(x,z)
    const out=Math.max(this.left-c,c-this.right,this.first-d,d-this.last)
    const y=this.snow(clamp(d,this.first-4,this.last+1))
    return mix(y,outside,ease((out-4)/77))
  }

  point(d:number,c:number,above:number,datum:number):Vector{
    return [this.x+this.nx*d+this.nz*c,this.snow(d)-datum+above,this.z+this.nz*d-this.nx*c]
  }
}
