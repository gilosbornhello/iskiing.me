import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage,
  Mesh, MeshBasicMaterial, Points, PointsMaterial, Vector3, type Scene,
} from 'three'
import { ease, clamp, mix } from './field'
import { Rider } from './motion'

const stages=172
const particles=190
const axis=new Vector3(),point=new Vector3()
const scratchColor=new Color(0x6a92b1), sparkling=new Color(0xf6fcff)
const attr=(n:number,size=3)=>new BufferAttribute(new Float32Array(n*size),size).setUsage(DynamicDrawUsage)

function powder(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=32
  const c=canvas.getContext('2d')!
  const g=c.createRadialGradient(16,16,0,16,16,16)
  g.addColorStop(0,'white')
  g.addColorStop(.34,'#fffffff5')
  g.addColorStop(1,'#ffffff00')
  c.fillStyle=g
  c.fillRect(0,0,32,32)
  return new CanvasTexture(canvas)
}

/** Paired edge marks or a single board track plus short-lived snow thrown by a turn.
 * Interpolate by distance so slow motion and different frame rates leave similar tracks. */
export class Wake {
  private readonly edge=attr(stages*4)
  private readonly tint=attr(stages*4,4)
  private readonly trail:Mesh<BufferGeometry,MeshBasicMaterial>
  private readonly particles=attr(particles)
  private readonly alpha=attr(particles,4)
  private readonly spray:Points<BufferGeometry,PointsMaterial>
  private readonly origin=new Vector3()
  private readonly step=new Vector3()
  private readonly vectors=new Float32Array(particles*3)
  private readonly life=new Float32Array(particles)
  private readonly traveled=new Float32Array(stages)
  private readonly valid=new Uint8Array(stages)
  private readonly indices=new Uint16Array(stages*12)
  private active:Rider|null=null
  private next=0
  private counter=0
  private meters=0
  private id=0
  private airborne=false
  private jitter=72

  constructor(scene:Scene) {
    const g=new BufferGeometry()
    g.setAttribute('position',this.edge)
    g.setAttribute('color',this.tint)
    g.setIndex(new BufferAttribute(this.indices,1).setUsage(DynamicDrawUsage))
    this.trail=new Mesh(g,new MeshBasicMaterial({vertexColors:true,side:DoubleSide,transparent:true,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-3}))
    this.trail.frustumCulled=false
    this.trail.name='Carved tracks'
    const clouds=new BufferGeometry()
    clouds.setAttribute('position',this.particles)
    clouds.setAttribute('color',this.alpha)
    this.spray=new Points(clouds,new PointsMaterial({vertexColors:true,map:powder(),size:.146,
      depthWrite:false,transparent:true}))
    this.spray.frustumCulled=false
    this.spray.name='Displaced snow'
    scene.add(this.trail,this.spray)
  }

  private random() {
    this.jitter=Math.imul(1664525,this.jitter)+1013904223>>>0
    return this.jitter/4294967296
  }

  private emit(r:Rider,side:number,k:number) {
    const i=this.id
    this.id=(i+1)%particles
    const t=this.random()
    const spread=(.9+this.random()*3.8)*k
    const edge=(r.board?.105:.166)*side
    this.particles.setXYZ(i,point.x+axis.x*edge,point.y+.05,point.z+axis.z*edge)
    this.vectors[i*3]=side*spread*axis.x-r.direction.x*t
    this.vectors[i*3+1]=1+(1+this.random()*2.3)*k
    this.vectors[i*3+2]=side*spread*axis.z-r.direction.z*t
    this.life[i]=.14+t*.41
  }

  private imprint(r:Rider,count:number,distance:number) {
    axis.crossVectors(r.direction,r.normal).normalize()
    const landing=this.airborne&&r.air<.08
    const inSnow=r.air<.08&&r.normal.y>.47
    const stride=distance/count
    for(let j=1;j<=count;j++){
      point.lerpVectors(this.origin,r.pos,j/count)
      const id=this.next
      this.next=(this.next+1)%stages
      this.counter=Math.min(this.counter+1,stages)
      this.meters+=stride
      this.traveled[id]=this.meters
      // Store the number of strips with each sample. Keep old tracks at a
      // gear change, but never join a single deck to a pair of ski tracks.
      this.valid[id]=inSnow&&(!landing||j===count)?(r.board?1:2):0
      if(!this.valid[id])continue
      for(let e=0;e<(r.board?2:4);e++){
        const lateral=r.board?(e?1:-1)*.146:((e&1)?.061:-.061)+(e>1?.158:-.158)
        const x=point.x+axis.x*lateral,z=point.z+axis.z*lateral
        this.edge.setXYZ(id*4+e,x,r.height.at(x,z,point.y)+.024,z)
      }
      const turn=clamp(Math.abs(r.roll)*3.9+Math.abs(r.normal.y-1)*1.3)
      const kick=landing?1.35:turn
      const n=landing?27:Math.floor(this.random()+.42+kick*4.4)
      for(let i=0;i<n;i++)this.emit(r,landing||!r.roll?i%2?1:-1:Math.sign(r.roll),kick)
    }
    this.airborne=r.air>=.08
    this.origin.copy(r.pos)
    let size=0
    for(let i=0;i<this.counter;i++){
      const a=(this.next+stages-i-1)%stages
      const b=(a+1)%stages
      if(!this.valid[a])continue
      const strength=.45*ease((44-this.meters+this.traveled[a])/20)
      for(let k=0;k<this.valid[a]*2;k+=2) {
        for(let side=0;side<2;side++)
          this.tint.setXYZW(a*4+k+side,scratchColor.r,scratchColor.g,scratchColor.b,strength*(side?.53:1))
        if(i===0||this.valid[b]!==this.valid[a])continue
        const v=a*4+k,w=b*4+k
        this.indices[size++]=v;this.indices[size++]=w;this.indices[size++]=v+1
        this.indices[size++]=w;this.indices[size++]=w+1;this.indices[size++]=v+1
      }
    }
    this.edge.needsUpdate=this.tint.needsUpdate=this.trail.geometry.index!.needsUpdate=true
    this.trail.geometry.setDrawRange(0,size)
  }

  update(r:Rider|null,dt:number,night:number) {
    this.trail.visible=this.spray.visible=!!r
    if(!r){this.active=null;return}
    const travel=this.step.subVectors(r.pos,this.origin).length()
    if(this.active!==r||travel>Math.max(3,dt*41)||(!dt&&travel>.39)){
      this.active=r
      this.origin.copy(r.pos)
      this.meters=this.next=this.counter=0
      this.airborne=r.air>.08
      this.life.fill(0)
      this.alpha.array.fill(0)
      this.alpha.needsUpdate=true
      this.trail.geometry.setDrawRange(0,0)
      return
    }
    this.trail.material.opacity=mix(1,.55,night)
    this.spray.material.opacity=mix(1,.42,night)
    if(dt<=0)return
    if(travel>.205)this.imprint(r,Math.ceil(travel/.34),travel)
    for(let i=0;i<particles;i++){
      if(this.life[i]<=0)continue
      this.life[i]=Math.max(0,this.life[i]-dt)
      const n=i*3, velocity=this.vectors
      this.particles.array[n]+=dt*velocity[n]
      this.particles.array[n+1]+=dt*(velocity[n+1]-4.905*dt)
      this.particles.array[n+2]+=dt*velocity[n+2]
      velocity[n+1]-=9.81*dt
      this.alpha.setXYZW(i,sparkling.r,sparkling.g,sparkling.b,ease(this.life[i]*4.4))
    }
    this.particles.needsUpdate=this.alpha.needsUpdate=true
  }
}
