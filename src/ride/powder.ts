import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Points,
  PointsMaterial, Vector3, type Scene,
} from 'three'
import { clamp, ease } from '../scene/field'
import type { Rider } from '../scene/motion'
import { Wake } from '../scene/wake'

const count=152
const point=new Vector3(),side=new Vector3(),velocity=new Vector3()
const day=new Color(0xf5fcff),nightBlue=new Color(0xb2cff1),tint=new Color()

/** The small ice crystals in Wake are only the sharp part of the plume.
 * Add overlapping clouds in world metres, with lateral ejection at an
 * edge change and a wider fan on touchdown. */
export class Powder extends Wake {
  private readonly position=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
  private readonly rgba=new BufferAttribute(new Float32Array(count*4),4).setUsage(DynamicDrawUsage)
  private readonly drift=new Float32Array(count*3)
  private readonly ttl=new Float32Array(count)
  private readonly age=new Float32Array(count)
  private readonly strength=new Float32Array(count)
  private readonly plume:Points<BufferGeometry,PointsMaterial>
  private readonly trace=new Vector3()
  private lastRider?:Rider
  private identity=0
  private raised=false
  private seed=527

  constructor(scene:Scene) {
    super(scene)
    const ice=scene.getObjectByName('Displaced snow') as Points<BufferGeometry,PointsMaterial>|undefined
    if (ice) ice.material.size=.061
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',this.position)
    geometry.setAttribute('color',this.rgba)
    this.plume=new Points(geometry,new PointsMaterial({
      size:.595,map:this.texture(),transparent:true,depthWrite:false,vertexColors:true,
    }))
    this.plume.name='Powder wake'
    this.plume.frustumCulled=false
    scene.add(this.plume)
  }

  private noise() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }

  private texture() {
    const tile=document.createElement('canvas')
    tile.width=tile.height=128
    const c=tile.getContext('2d')!
    for (let i=0;i<98;i++) {
      const theta=this.noise()*2*Math.PI, d=Math.pow(this.noise(),.71)*51
      const x=64+d*Math.cos(theta),y=64+d*Math.sin(theta),r=3+this.noise()*(54-d)*.58
      const soft=c.createRadialGradient(x,y,0,x,y,r)
      soft.addColorStop(0,'#ffffff65')
      soft.addColorStop(1,'#ffffff00')
      c.fillStyle=soft
      c.fillRect(x-r,y-r,2*r,2*r)
    }
    return new CanvasTexture(tile)
  }

  private throwSnow(r:Rider,power:number,sign:number,landing:boolean) {
    const id=this.identity
    this.identity=(id+1)%count
    const length=landing?this.noise()*1.2-.65:-.15-this.noise()*.55
    const offset=sign*(r.board?.13:.17)
    point.copy(r.pos).addScaledVector(r.direction,length).addScaledVector(side,offset)
    point.y=r.height.at(point.x,point.z,point.y)+.056
    this.position.setXYZ(id,point.x,point.y,point.z)
    const impulse=(.4+this.noise()*.9)*power
    velocity.copy(side).multiplyScalar(sign*(.72+4.92*impulse)).addScaledVector(r.normal,.74+2.78*impulse)
      .addScaledVector(r.forward,this.noise()*.24*r.measuredSpeed)
    velocity.toArray(this.drift,id*3)
    this.age[id]=0
    this.ttl[id]=.13+.15*this.noise()+.35*impulse
    this.strength[id]=clamp(.12+.56*power+.16*this.noise())
  }

  override update(r:Rider|null,dt:number,night:number,brake=0) {
    super.update(r,dt,night)
    this.plume.visible=!!r
    if (!r) { this.lastRider=undefined; return }
    const d=this.trace.distanceTo(r.pos)
    if (r!==this.lastRider || d>Math.max(2.4,dt*39) || dt<=0 && d>.45) {
      this.lastRider=r
      this.trace.copy(r.pos)
      this.raised=r.air>.075
      this.ttl.fill(0)
      this.rgba.array.fill(0)
      this.rgba.needsUpdate=true
      return
    }
    this.plume.material.opacity=1-.44*night
    if (!dt) return
    tint.copy(day).lerp(nightBlue,night)
    side.crossVectors(r.direction,r.normal).normalize()
    const ground=r.air<.073
    const landing=ground && this.raised
    if (ground && r.normal.y>.37 && (d>.012 || landing)) {
      const slip=clamp((1-r.forward.dot(r.direction))*1.9)
      const effort=clamp(Math.abs(r.roll)*1.16+slip*.83+brake*.88)
      const power=landing?1.28:effort*clamp(.27+r.measuredSpeed/19)
      const n=landing?53:Math.min(24,Math.floor(this.noise()+d*(.94+15*power)))
      for (let k=0;k<n;k++) {
        const sign=landing || brake>.47 || !r.roll?(k%2===0?-1:1):Math.sign(r.roll)
        this.throwSnow(r,power,sign,landing)
      }
    }
    this.trace.copy(r.pos)
    this.raised=!ground
    const xyz=this.position.array
    for (let i=0;i<count;i++) {
      if (!this.ttl[i]) continue
      const t=(this.age[i]+=dt)/this.ttl[i]
      if (t>=1) {
        this.ttl[i]=0
        this.rgba.setW(i,0)
        continue
      }
      const j=3*i
      xyz[j]+=this.drift[j]*dt
      xyz[j+1]+=(this.drift[j+1]-4.905*dt)*dt
      this.drift[j+1]-=9.81*dt
      xyz[j+2]+=this.drift[j+2]*dt
      this.rgba.setXYZW(i,tint.r,tint.g,tint.b,this.strength[i]*ease(t*7.4)*ease((1-t)*1.74))
    }
    this.position.needsUpdate=this.rgba.needsUpdate=true
  }
}
