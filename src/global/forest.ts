import { Frustum, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3,
  type PerspectiveCamera } from 'three'
import { clamp, mix } from '../scene/field'
import { publishInstances } from '../scene/instances'
import type { Mountain } from '../scene/world'
import type { Ropeway } from './atlas'
import type { Corridors, SkiField } from './grid'
import type { SiteData, Slope } from './payload'

function random(key:string){
  let seed=17
  for(const c of key)seed=Math.imul(seed^c.charCodeAt(0),16777619)
  return ()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
}

const cells=(x:number,z:number)=>Math.floor(x/8)*65536+Math.floor(z/8)

export const forestLevel=(data:SiteData)=>data.area.indoor?-500:
  data.area.simulation==='air'?450:data.area.code==='NZ'?1190:clamp(4300-39*Math.abs(data.area.lat),980,3720)

/** Seed clearings around every trail and cable. Instancing uses a compact bank
 * of transforms and only upgrades the visible near field to detailed firs. */
export class AlpineForest {
  private readonly pos:Float32Array
  private readonly matrices:Float32Array
  private readonly groups:InstancedMesh[]=[]
  private readonly counts=new Uint32Array(11)
  private readonly frustum=new Frustum()
  private readonly matrix=new Matrix4()
  private readonly previous=new Vector3(1e7,0,0)
  private readonly angle=new Quaternion()
  private readonly near:number
  private readonly far:number
  private omitted?:Uint8Array
  private overview=false
  private width=0

  constructor(world:Mountain,data:SiteData,field:SkiField,lanes:Corridors,slopes:Slope[],lifts:Ropeway[],coarse:boolean){
    const rng=random(data.id)
    const {x,z}=field.dem
    this.near=coarse?245:390
    this.far=Math.max(4800,Math.hypot(x,z)*1.8)
    const density=data.area.indoor?0:Math.min(coarse?7800:14200,Math.ceil(x*z/126))
    const positions:number[]=[],transforms:number[]=[]
    const occupied=new Set<number>()
    for(const {lift} of lifts){
      const p=lift.loop
      for(let i=0;i<lift.upSamples;i++){
        const key=cells(p[i][0],p[i][2])
        const size=i<3||i>=lift.upSamples-3?2:1
        for(let n=-size;n<=size;n++)for(let e=-size;e<=size;e++)occupied.add(key+n*65536+e)
      }
    }
    const treeline=forestLevel(data)
    const place=(a:number,b:number)=>{
      if(Math.abs(a)>x-11||Math.abs(b)>z-11||occupied.has(cells(a,b)))return
      lanes.sample(a,b,false)
      if(lanes.distance<lanes.radius+6)return
      const h=field.at(a,b)
      const gradient=Math.abs(field.at(a+4,b)-h)+Math.abs(field.at(a,b+4)-h)
      const ice=h+field.datum>treeline+90*Math.sin(a*.004)*Math.cos(b*.006)
      const rock=ice||gradient>3.15||rng()<.055
      if(ice&&rng()>.4)return
      const size=rock?1.8+rng()*5.2:(12+17*rng())*(1-clamp(gradient-1.1)*.29)
      const width=size*(.77+rng()*.36)
      const kind=rock?4+Math.floor(rng()*3):Math.floor(rng()*4)
      const angle=rng()*Math.PI*2
      const y=h-size*(rock?.19:.069)
      occupied.add(cells(a,b))
      positions.push(a,y,b,kind)
      const ca=Math.cos(angle)*width,sa=Math.sin(angle)*width
      transforms.push(ca,0,-sa,0, 0,size,0,0, sa,0,ca,0, a,y,b,1)
      this.counts[kind]++
    }
    const spacing=Math.max(11,data.area.km*1000/Math.max(1,density)*1.25)
    if(density)for(const route of slopes){
      if(positions.length>=density*2.4)break
      for(let i=1;i<route.points.length;i++){
        const p=route.points[i-1],q=route.points[i]
        const dx=q[0]-p[0],dz=q[2]-p[2],d=Math.hypot(dx,dz)
        for(let m=rng()*spacing;m<d;m+=spacing){
          const s=(route.width*.5+8+rng()**1.4*76)*(rng()<.5?1:-1)/d
          place(mix(p[0],q[0],m/d)+s*dz,mix(p[2],q[2],m/d)-s*dx)
        }
      }
    }
    for(let j=0;j<density*4&&positions.length<density*4;j++){
      const a=x*(2*rng()-1),b=z*(2*rng()-1)
      // Break up the rectangular boundary of a local height grid. Keep
      // every planted corridor intact, thinning only the outer background.
      const edge=Math.min(x-Math.abs(a),z-Math.abs(b))
      const fringe=Math.min(490,.34*Math.min(x,z))*(.78+.22*Math.sin(.021*a+.012*b))
      if(edge<fringe&&rng()>edge/fringe)continue
      // Thin the high forest into ridges and leave scattered natural glades.
      if(Math.sin(a*.017+b*.005)*Math.cos(b*.009)+.31*Math.sin(b*.043-a*.012)>.39&&rng()<.83)continue
      place(a,b)
    }
    this.pos=new Float32Array(positions)
    this.matrices=new Float32Array(transforms)
    const material=new MeshLambertMaterial({vertexColors:true})
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float range=length(cameraPosition-instanceMatrix[3].xyz);
        float factor=1.+1.18*smoothstep(660.,3900.,range)+.78*smoothstep(4400.,13600.,range);
        transformed.y-=.068;
        transformed*=factor;
        transformed.y+=.068;
      `)
    }
    if(!positions.length)return
    for(let i=0;i<11;i++){
      const name=i<4?'TreeFar'+i:i<7?'Rock'+(i-4):'Tree'+(i-7)
      const mesh=new InstancedMesh(world.kits.get(name)!,material,this.counts[i<7?i:i-7])
      mesh.name=name
      mesh.frustumCulled=false
      mesh.castShadow=mesh.receiveShadow=true
      this.groups.push(mesh)
      world.scene.add(mesh)
    }
  }

  /** Set all building footprints in local metres after the map layer arrives.
   * Passing an empty list restores the original seeded landscape. */
  clearSites(bounds:Array<[number,number,number,number]>){
    const p=this.pos
    this.omitted=bounds.length?new Uint8Array(p.length/4):undefined
    if(this.omitted)for(let i=0;i<p.length;i+=4){
      const x=p[i],z=p[i+2]
      for(const [x0,z0,x1,z1] of bounds)if(x>=x0&&x<=x1&&z>=z0&&z<=z1){
        this.omitted[i/4]=1
        break
      }
    }
    this.overview=false
    this.previous.set(1e7,0,0)
  }

  update(camera:PerspectiveCamera,shadowPass=false) {
    if(!this.groups.length)return
    const far=shadowPass||camera.position.lengthSq()>this.far*this.far
    if(far&&this.overview)return
    if(!far&&!this.overview&&this.previous.distanceToSquared(camera.position)<1.7&&
      this.angle.angleTo(camera.quaternion)<.003&&this.width===camera.aspect)return
    this.previous.copy(camera.position)
    this.angle.copy(camera.quaternion)
    this.width=camera.aspect
    this.overview=far
    const frustum=this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const p=this.pos
    this.counts.fill(0)
    for(let i=0;i<p.length;i+=4){
      if(this.omitted?.[i/4])continue
      const x=p[i],y=p[i+1],z=p[i+2]
      let k=p[i+3]
      if(!far){
        let visible=true
        for(let j=0;j<6;j++){
          const plane=frustum.planes[j],n=plane.normal
          if(n.x*x+n.y*y+n.z*z+plane.constant< -40){visible=false;break}
        }
        if(!visible)continue
        const d2=(camera.position.x-x)**2+(camera.position.y-y)**2+(camera.position.z-z)**2
        if(k<4&&d2<this.near*this.near)k+=7
      }
      this.groups[k].setMatrixAt(this.counts[k]++,this.matrix.fromArray(this.matrices,4*i))
    }
    this.groups.forEach((group,i)=>publishInstances(group,this.counts[i]))
  }
}
