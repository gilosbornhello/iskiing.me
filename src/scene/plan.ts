import { isLift, type Item, type Vector } from '../data/resorts'
import { Way, clamp, mix } from './field'

type Pair=[number,number]

/** North at the top, east on the right. The riders' clock measures horizontal
 * length. The rope clock measures 3D length. Both need the same on-map touch
 * target as the progress slider, including the early stop on run 3A. */
export class RoutePlan {
  static readonly width=240
  static readonly height=140
  readonly x:number
  readonly y:number
  readonly scale:number
  readonly end:number
  readonly length:number
  readonly trace:Pair[]
  private readonly clock:Way
  private readonly spatial:Way

  constructor(item:Item,companion?:Item){
    const points=pathOf(item)
    this.spatial=new Way(points,true)
    this.clock=isLift(item)?this.spatial:new Way(points)
    this.end=this.clock.length
    this.length=this.spatialAt(1)
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
    for(const [n,,e] of companion?[...points,...pathOf(companion)]:points){
      minX=Math.min(minX,e)
      maxX=Math.max(maxX,e)
      minY=Math.min(minY,-n)
      maxY=Math.max(maxY,-n)
    }
    // Use the same scale for both legs of a circuit. Leave room for a turn
    // away from the centreline and keep the north arrow off the route.
    this.scale=Math.min(201/Math.max(478,maxX-minX),102/Math.max(276,maxY-minY))
    this.x=RoutePlan.width/2-(minX+maxX)*this.scale/2
    this.y=RoutePlan.height/2-(minY+maxY)*this.scale/2
    this.trace=points.map(point=>this.project(point))
  }

  project([n,,e]:Vector):Pair{return [this.x+e*this.scale,this.y-n*this.scale]}

  private spatialAt(t:number){
    const d=clamp(t)*this.end
    const ds=this.clock.distances
    const arc=this.spatial.distances
    let lo=0,hi=ds.length-1
    while(lo+1<hi){
      const mid=(lo+hi)>>1
      if(ds[mid]>d)hi=mid
      else lo=mid
    }
    return mix(arc[lo],arc[hi],(d-ds[lo])/Math.max(.00001,ds[hi]-ds[lo]))
  }
  remaining(t:number){return Math.max(0,this.length-this.spatialAt(t))}

  /** Project a map tap onto the nearest segment rather than the nearest vertex. */
  locate(x:number,y:number){
    let best=Infinity,distance=0
    const ds=this.clock.distances
    for(let i=1;i<this.trace.length;i++){
      const [ax,ay]=this.trace[i-1],[bx,by]=this.trace[i]
      const u=bx-ax,v=by-ay
      const t=clamp(((x-ax)*u+(y-ay)*v)/Math.max(.00000001,u*u+v*v))
      const error=(x-ax-t*u)**2+(y-ay-t*v)**2
      if(error<best){
        best=error
        distance=mix(ds[i-1],ds[i],t)
      }
    }
    return clamp(distance/this.end)
  }
}

export function pathOf(item:Item):Vector[]{
  if(isLift(item))return item.loop.slice(0,item.upSamples)
  if(!item.stopBefore)return item.points
  const way=new Way(item.points)
  const stop=way.length-item.stopBefore
  const at=way.distances.findIndex(d=>d>=stop)
  return item.points.slice(0,at).concat([way.get(stop).toArray()])
}
