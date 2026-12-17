import { Box3, InstancedMesh, Matrix4, Ray, Vector3, type Camera, type Scene } from 'three'
import type { Guest } from '../scene/traffic'
import { Carrier } from '../scene/motion'

const matrix=new Matrix4(), inverse=new Matrix4()
const localCamera=new Vector3(), localAim=new Vector3(), aim=new Vector3(), size=new Vector3()
const offset=new Vector3(), impact=new Vector3()
const box=new Box3(), ray=new Ray()
const cells=32
const key=(x:number,z:number)=>x*65536+z

/** A platform on a projected map may share a coordinate with a run. Hide
 * only the individual structural members that cross the camera-to-rider
 * segment, and restore every transform once the rider has passed. */
export class Clearance {
  private readonly structures?:InstancedMesh
  private readonly original?:Float32Array
  private readonly bins=new Map<number,number[]>()
  private readonly hidden=new Set<number>()
  private readonly candidates=new Set<number>()
  private readonly next=new Set<number>()

  constructor(scene:Scene) {
    const m=scene.getObjectByName('Ropeway_Structures')
    if (!(m instanceof InstancedMesh)) return
    this.structures=m
    this.original=new Float32Array(m.instanceMatrix.array)
    for (let i=0;i<m.count;i++) {
      m.getMatrixAt(i,matrix)
      offset.setFromMatrixPosition(matrix)
      size.setFromMatrixScale(matrix)
      const extent=size.length()*.5+2
      const x0=Math.floor((offset.x-extent)/cells),x1=Math.floor((offset.x+extent)/cells)
      const z0=Math.floor((offset.z-extent)/cells),z1=Math.floor((offset.z+extent)/cells)
      for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) {
        const id=key(x,z)
        const indices=this.bins.get(id)
        if (indices) indices.push(i)
        else this.bins.set(id,[i])
      }
    }
  }

  update(camera:Camera,rider:Guest) {
    const m=this.structures
    if (!m || !this.original) return
    const pos=camera.position
    aim.copy(rider.pos)
    aim.y+=rider instanceof Carrier?-1.86:.87
    this.candidates.clear()
    this.next.clear()
    const steps=Math.ceil(pos.distanceTo(aim)/12)+1
    for (let i=0;i<=steps;i++) {
      offset.lerpVectors(pos,aim,i/steps)
      const bin=this.bins.get(key(Math.floor(offset.x/cells),Math.floor(offset.z/cells)))
      if (bin) for (const n of bin) this.candidates.add(n)
    }
    for (const n of this.candidates) {
      matrix.fromArray(this.original,n*16)
      size.setFromMatrixScale(matrix)
      if (Math.min(size.x,size.y,size.z)<.001) continue
      inverse.copy(matrix).invert()
      localCamera.copy(pos).applyMatrix4(inverse)
      localAim.copy(aim).applyMatrix4(inverse)
      const margin=rider instanceof Carrier?.36:.71
      box.max.set(.5+margin/size.x,.5+margin/size.y,.5+margin/size.z)
      box.min.copy(box.max).negate()
      let blocked=box.containsPoint(localCamera)||box.containsPoint(localAim)
      if (!blocked) {
        ray.origin.copy(localCamera)
        ray.direction.subVectors(localAim,localCamera).normalize()
        if (ray.intersectBox(box,impact)) blocked=impact.distanceToSquared(localCamera)<localAim.distanceToSquared(localCamera)
      }
      if (blocked) this.next.add(n)
    }
    const attr=m.instanceMatrix
    let dirty=false
    attr.clearUpdateRanges()
    for (const n of this.hidden) if (!this.next.has(n)) {
      matrix.fromArray(this.original,n*16)
      m.setMatrixAt(n,matrix)
      attr.addUpdateRange(n*16,16)
      dirty=true
    }
    for (const n of this.next) if (!this.hidden.has(n)) {
      m.setMatrixAt(n,matrix.makeTranslation(0,-100000,0))
      attr.addUpdateRange(n*16,16)
      dirty=true
    }
    if (dirty) {
      this.hidden.clear()
      for (const n of this.next) this.hidden.add(n)
      attr.needsUpdate=true
    }
  }
}
