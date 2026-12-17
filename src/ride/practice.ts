import {
  BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh,
  MeshBasicMaterial, Vector3, type Scene,
} from 'three'
import type { Skater } from './dynamics'
import { practiceLine, type TechniqueName } from './technique'

const cadence=1.94, count=74, stride=12
const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3()
const corners=[a,b,c,c,d,a]

/** A short, forward-moving section of the lesson's reference curve.
 * Keep world-space sampling fixed when the camera advances or rewinds.
 * The blue dashes remain on the snow when a player takes over. */
export class Practice {
  private readonly positions=new Float32BufferAttribute(new Float32Array(count*6*3),3)
  private readonly geometry=new BufferGeometry()
  private readonly dots=new Mesh(this.geometry,new MeshBasicMaterial({
    side:DoubleSide,color:0x0075af,transparent:true,opacity:.68,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1.7,polygonOffsetUnits:-2,
  }))
  private owner?:Skater
  private segment=0
  private skill?:TechniqueName

  constructor(scene:Scene) {
    this.positions.setUsage(DynamicDrawUsage)
    this.geometry.setAttribute('position',this.positions)
    this.dots.name='Practice line'
    this.dots.frustumCulled=false
    this.dots.visible=false
    this.dots.material.forceSinglePass=true
    scene.add(this.dots)
  }

  draw(s:Skater|undefined,skill:TechniqueName|undefined,enabled:boolean,distance:number) {
    this.dots.visible=!!s && !!skill && enabled && !s.race && !s.pipe
    if (!s || !skill || !this.dots.visible) return
    const segment=Math.floor(distance/stride)
    if (s===this.owner && skill===this.skill && segment===this.segment) return
    this.owner=s
    this.skill=skill
    this.segment=segment
    const earliest=Math.max(0,Math.floor((segment*stride-16)/cadence))
    let vertex=0
    for (let i=earliest;i<earliest+count;i++) {
      const lo=s.start+i*cadence,hi=lo+1.23
      if (hi>s.trail.length) break
      const x0=practiceLine(skill,s.trail,s.start,lo)
      const x1=practiceLine(skill,s.trail,s.start,hi)
      s.trail.sample(lo,x0-.104,a)
      s.trail.sample(lo,x0+.104,b)
      s.trail.sample(hi,x1+.078,c)
      s.trail.sample(hi,x1-.078,d)
      for (const p of corners) this.positions.setXYZ(vertex++,p.x,p.y+.052,p.z)
    }
    this.geometry.setDrawRange(0,vertex)
    this.positions.needsUpdate=true
  }
}
