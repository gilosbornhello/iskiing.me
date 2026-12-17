import {
  BoxGeometry, BufferGeometry, Color, Euler, Float32BufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments,
  Matrix4, Quaternion, Vector3,
} from 'three'
import type { Vector } from '../data/resorts'
import { Way } from '../scene/field'
import type { Mountain } from '../scene/world'
import type { Ropeway } from './atlas'
import type { Corridors, SkiField } from './grid'
import { passengerHeight } from './miniatures'
import type { SiteData } from './payload'

const upAxis=new Vector3(0,1,0)
const metal=0x495d69, orange=0xed6233, warm=0xffc958, glass=0x275370,white=0xf7fdff

/** Shared boxes instead of thousands of draw calls. Dimensions are ground metres. */
export class Parts {
  private readonly transforms:number[]=[]
  private readonly colors:number[]=[]
  private readonly matrix=new Matrix4()
  private readonly quaternion=new Quaternion()
  private readonly position=new Vector3()
  private readonly scale=new Vector3()
  private readonly tint=new Color()
  private readonly angles=new Euler()

  private append(hex:number){
    this.matrix.compose(this.position,this.quaternion,this.scale).toArray(this.transforms,this.transforms.length)
    this.tint.setHex(hex).toArray(this.colors,this.colors.length)
  }

  block(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,color:number){
    this.quaternion.setFromAxisAngle(upAxis,yaw)
    this.position.set(x,y,z)
    this.scale.set(w,h,d)
    this.append(color)
  }

  beam(a:Vector,b:Vector,w:number,color:number){
    this.position.set((b[0]+a[0])*.5,(b[1]+a[1])*.5,(b[2]+a[2])*.5)
    this.scale.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const height=this.scale.length()
    if(height<.01)return
    this.quaternion.setFromUnitVectors(upAxis,this.scale.normalize())
    this.scale.set(w,height,w)
    this.append(color)
  }

  plank(a:Vector,b:Vector,w:number,h:number,color:number){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const pitch=-Math.atan2(dy,Math.hypot(dx,dz))
    this.position.set((b[0]+a[0])*.5,(b[1]+a[1])*.5,(b[2]+a[2])*.5)
    this.quaternion.setFromEuler(this.angles.set(pitch,Math.atan2(dx,dz),0,'YXZ'))
    this.scale.set(w,h,Math.hypot(dx,dy,dz)+.04)
    this.append(color)
  }

  attach(world:Mountain,name:string,material=world.enamel){
    if(!this.transforms.length)return
    const g=new BoxGeometry(1,1,1)
    g.setAttribute('color',new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count*3).fill(1),3))
    const mesh=new InstancedMesh(g,material,this.transforms.length/16)
    mesh.name=name
    mesh.instanceMatrix.array.set(this.transforms)
    for(let i=0;i<mesh.count;i++)mesh.setColorAt(i,this.tint.fromArray(this.colors,i*3))
    mesh.castShadow=mesh.receiveShadow=true
    world.scene.add(mesh)
    return mesh
  }
}

function lodge(parts:Parts,field:SkiField,lanes:Corridors,point:Vector,yaw:number){
  const [a,,b]=point
  for(const side of [1,-1]){
    const x=a+Math.cos(yaw)*side*28-Math.sin(yaw)*30,z=b-Math.sin(yaw)*side*28-Math.cos(yaw)*30
    if(Math.abs(x)>field.dem.x-28||Math.abs(z)>field.dem.z-28)continue
    lanes.sample(x,z,false)
    if(lanes.distance<lanes.radius+22)continue
    const ground=field.at(x,z)
    parts.block(x,ground+2,z,36,16,19,yaw,0xad7350)
    for(let j=0;j<3;j++){
      const floor=ground+2.2+j*3.6
      parts.block(x,floor,z,36.25,1.94,19.4,yaw,glass)
      parts.block(x,floor-1.34,z,37.1,.52,20.3,yaw,0xf8e8d8)
      for(let k=-3;k<=3;k++){
        const shift=5*k
        parts.block(x+shift*Math.cos(yaw),floor,z-shift*Math.sin(yaw),.44,2.12,19.8,yaw,0xbf8657)
      }
    }
    parts.block(x,ground+10.4,z,38,.92,21,yaw,0x8b5039)
    parts.block(x,ground+11,z,37.7,.5,20.7,yaw,white)
    return
  }
}

function surfaceTrack(parts:Parts,wire:number[],track:Ropeway){
  const {lift}=track,p=lift.loop
  const belt=lift.kind==='magic_carpet'
  const deck:Vector[]=[],running:Vector[]=[]
  for(let i=0;i<lift.upSamples;i++){
    const prev=p[Math.max(0,i-1)],next=p[Math.min(i+1,lift.upSamples-1)]
    const yaw=Math.atan2(next[0]-prev[0],next[2]-prev[2])
    const [x,y,z]=p[i],h=y-passengerHeight
    const armX=x+Math.cos(yaw)*.58,armZ=z-Math.sin(yaw)*.58
    const at:Vector=[armX,h+(belt?.17:1.12),armZ]
    deck.push([x,h-.12,z])
    running.push(at)
    if(!i)continue
    if(belt){
      parts.beam(running[i-1],at,.14,orange)
      // A thin belt, built in world coordinates along each surveyed bend.
      const a=deck[i-1],b=deck[i]
      parts.plank(a,b,1.25,.19,glass)
    }else{
      wire.push(...running[i-1],...at)
      if(i%4===0)parts.block(armX,h+.53,armZ,.085,1.22,.085,yaw,orange)
    }
  }
}

export function buildFacilities(world:Mountain,field:SkiField,lanes:Corridors,ropes:Ropeway[],data:SiteData,coarse:boolean){
  if(data.area.simulation==='air')return
  const parts=new Parts(), wire:number[]=[]
  const small=data.l.length<50
  const maximum=coarse?320:540
  for(let i=0;i<ropes.length;i++){
    const {lift,supports}=ropes[i]
    if(!lift.surface){
      const curve=lift.loop
      for(let k=1;k<curve.length;k++)wire.push(...curve[k-1],...curve[k])
    }else surfaceTrack(parts,wire,ropes[i])
    for(const {top:[x,y,z],yaw,stations} of supports){
      const h=field.at(x,z)
      if(stations){
        const width=lift.surface?4.7:10.4
        const depth=lift.surface?6:15
        parts.block(x,y+1.65,z,width,2.5,depth,yaw,white)
        parts.block(x,y+1.34,z,width+.1,.88,depth+.1,yaw,lift.gondola?orange:glass)
        parts.block(x,y+3,z,width+.48,.48,depth+.46,yaw,white)
        if(lift.surface){
          for(const s of [-1,1])parts.block(x+Math.cos(yaw)*s*2,(h+y)*.5,z-Math.sin(yaw)*s*2,.19,y-h+1.05,.31,yaw,metal)
        }else parts.block(x,(h+y)*.5,z,1.1,y-h+1.05,2.2,yaw,metal)
        parts.block(x,h+.13,z,width+.26,.36,depth+1,yaw,0xb4c4d4)
      }else if(!lift.surface){
        const rise=y-h
        parts.block(x,h+rise*.5,z,.63,rise+.12,.63,yaw,metal)
        parts.block(x,y+.33,z,lift.gondola?6.9:5.8,.42,.94,yaw,metal)
        if(small){
          parts.block(x,h+1.21,z,1.26,2.58,1.26,yaw,orange)
          for(const s of [-1,1]){
            parts.beam([x,y-1.7,z],[x+Math.cos(yaw)*2.26*s,y+.38,z-Math.sin(yaw)*2.26*s],.27,metal)
          }
        }
      }
    }
    if(i<5&&!data.area.indoor&&!lift.surface)lodge(parts,field,lanes,supports[0].top,supports[0].yaw)
  }
  const lit=world.atlas.routes.filter((_,i)=>data.r[i][5]===true)
  const open=data.area.indoor?[]:lit.length?lit:world.atlas.routes.slice(0,4)
  for(const route of open){
    const way=new Way(route.points)
    for(let d=22;d<way.length;d+=84){
      if(world.atlas.lamps.length>=maximum)break
      const point=way.get(d),dir=way.get(d+4).sub(way.get(d-4)).setY(0).normalize()
      const shift=route.corridor*.5+3
      const x=point.x+dir.z*shift,z=point.z-dir.x*shift
      lanes.sample(x,z,false)
      if(lanes.distance<lanes.radius+1)continue
      const h=field.at(x,z)
      parts.block(x,h+5.1,z,.24,10.6,.24,0,metal)
      parts.block(x,h+1.18,z,.72,2.5,.72,0,orange)
      parts.block(x,h+10.3,z,1.4,.82,.63,Math.atan2(dir.x,dir.z),warm)
      world.atlas.lamps.push([x,h+10.3,z])
    }
  }
  if(wire.length){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(wire,3))
    const lines=new LineSegments(g,new LineBasicMaterial({color:0x192f44,transparent:true,opacity:.79}))
    lines.name='Ropeway_Cables'
    world.scene.add(lines)
  }
  parts.attach(world,'Ropeway_Structures')
}
