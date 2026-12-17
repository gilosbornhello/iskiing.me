import type { Vector } from '../data/resorts'

export const clamp = (x: number, lo=0, hi=1) => Math.max(lo,Math.min(x,hi))
export const mix = (a: number,b: number,t: number) => a+(b-a)*t

/** Distance along plan or rope. Uses the actual arclength, independent of control point density. */
export class Polyline {
  readonly distances: Float64Array
  readonly length: number
  readonly points: Vector[]
  constructor(points: Vector[], spatial=false) {
    this.points = points
    this.distances = new Float64Array(points.length)
    let sum=0
    for (let i=1; i<points.length; i++) {
      const a=points[i-1],b=points[i]
      sum+=Math.hypot(b[0]-a[0],spatial ? b[1]-a[1] : 0,b[2]-a[2])
      this.distances[i]=sum
    }
    this.length=sum
  }
  sample<T>(d: number, out:{set(x:number,y:number,z:number):T}):T {
    const ds=this.distances
    let lo=0, hi=ds.length-1
    while (lo<hi-1) {
      const m=(lo+hi)>>1
      if (ds[m]>d) hi=m
      else lo=m
    }
    const t=clamp((d-ds[lo])/Math.max(ds[hi]-ds[lo],.0001))
    const a=this.points[lo],b=this.points[hi]
    return out.set(mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t))
  }
}
