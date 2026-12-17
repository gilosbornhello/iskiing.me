import { Vector3, type BufferGeometry } from 'three'
import type { Vector } from '../data/resorts'

/** 2D spatial index of the real triangles exported by Blender. Use barycentric heights to
 *  keep the skis on the mesh even at the lip of the pipe or between survey samples. */
export class HeightField {
  private readonly cells = new Map<number, number[]>()
  private readonly xyz: Float32Array
  private readonly tri: Uint16Array | Uint32Array
  private readonly resolution = 19

  constructor(surface: BufferGeometry) {
    this.xyz = surface.getAttribute('position').array as Float32Array
    this.tri = surface.getIndex()!.array as Uint16Array | Uint32Array
    const v = this.xyz, f = this.tri, s = this.resolution
    for (let i = 0; i < f.length; i += 3) {
      const a = 3 * f[i], b = 3 * f[i+1], c = 3 * f[i+2]
      const xmin = Math.floor(Math.min(v[a],v[b],v[c])/s)
      const xmax = Math.floor(Math.max(v[a],v[b],v[c])/s)
      const zmin = Math.floor(Math.min(v[a+2],v[b+2],v[c+2])/s)
      const zmax = Math.floor(Math.max(v[a+2],v[b+2],v[c+2])/s)
      for (let x=xmin; x<=xmax; x++) for (let z=zmin; z<=zmax; z++) {
        const id = x*1024+z
        let cell = this.cells.get(id)
        if (!cell) this.cells.set(id, cell=[])
        cell.push(i)
      }
    }
  }

  at(x: number, z: number, fallback = -30) {
    const s = this.resolution
    const cell = this.cells.get(Math.floor(x/s)*1024 + Math.floor(z/s))
    if (!cell) return fallback
    const p = this.xyz, tri = this.tri
    for (let k=0; k<cell.length; k++) {
      const i = cell[k], a = tri[i]*3, b = tri[i+1]*3, c = tri[i+2]*3
      const ax=p[a], az=p[a+2], bx=p[b]-ax, bz=p[b+2]-az, cx=p[c]-ax, cz=p[c+2]-az
      const det=bx*cz-bz*cx
      if (Math.abs(det)<1e-10) continue
      const u=((x-ax)*cz-(z-az)*cx)/det
      if (u<-.00001 || u>1.00001) continue
      const v=((z-az)*bx-(x-ax)*bz)/det
      if (v>=-.00001 && u+v<=1.00001) return p[a+1]+(p[b+1]-p[a+1])*u+(p[c+1]-p[a+1])*v
    }
    return fallback
  }
}

export const clamp = (x: number, lo=0, hi=1) => Math.max(lo,Math.min(x,hi))
export const mix = (a: number,b: number,t: number) => a+(b-a)*t
export const ease = (x: number) => {const t=clamp(x); return t*t*(3-2*t)}
export const loop = (n: number) => n - Math.floor(n)
export const tau = Math.PI*2

/** Distance along plan or rope. Uses the actual arclength, independent of control point density. */
export class Way {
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
  get(d: number, out=new Vector3()) {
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
