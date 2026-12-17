import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'
import type { Mountain } from '../scene/world'
import { clamp, mix } from '../scene/field'
import type { Vector } from '../data/resorts'
import type { IndoorPlan } from './indoor'
import { Parts } from './facilities'

const blue=0x12869e,pale=0xe8f9ff,steel=0x638092
const roofRise=(t:number)=>Math.sin(t*Math.PI)*2.6

/** Build a continuous painted winter panorama on each end and side of the hall.
 * All panels share one unlit draw call, including their distant ridge silhouettes. */
function murals(world:Mountain,hall:IndoorPlan,ceiling:number){
  const xyz:number[]=[],rgb:number[]=[],indices:number[]=[]
  const color=new Color()
  const at=(d:number,c:number,y:number)=>hall.point(d,c,y,world.atlas.datum)
  const vertex=(p:Vector,hex:number)=>{
    xyz.push(...p)
    color.setHex(hex)
    rgb.push(color.r,color.g,color.b)
  }
  function paint(a:number,b:number,x:number,z:number){
    const len=Math.hypot(a-x,b-z)
    const n=Math.ceil(len/3)
    for(let i=0;i<=n;i++){
      const t=i/n,d=mix(a,x,t),c=mix(b,z,t)
      const upper=ceiling*(.54+.19*Math.cos(d*.078+c*.064)+.125*Math.sin(d*.343-c*.314)+.04*Math.sin(i*.72))
      const lower=Math.min(upper-.24,ceiling*(.29+.11*Math.cos(c*.059-d*.084)+.05*Math.sin(d*.226+c*.219)))
      const base=xyz.length/3
      vertex(at(d,c,-.85),0x89b1c9)
      vertex(at(d,c,lower),0x4e819d)
      vertex(at(d,c,lower),0xb0d6e7)
      vertex(at(d,c,upper),0x91b9cc)
      vertex(at(d,c,upper),0xe8faff)
      vertex(at(d,c,ceiling+.26+roofRise((c-left)/(right-left))),0x71bbd6)
      if(i)for(let j=0;j<6;j+=2){
        const k=base+j
        indices.push(k-6,k-5,k,k-5,k+1,k)
      }
    }
  }
  const {first,last,left,right}=hall
  paint(first,left,last,left);paint(first,right,last,right)
  paint(first,left,first,right);paint(last,left,last,right)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new Float32BufferAttribute(rgb,3))
  g.setIndex(indices)
  const mural=new Mesh(g,new MeshBasicMaterial({side:DoubleSide,vertexColors:true}))
  mural.name='Hall_Mountains'
  world.scene.add(mural)
  return mural
}

/** Geometry follows the surveyed principal axis in site metres. The roof and
 * walls are removed in overview so the selection UI can see every piste. */
export function buildHall(world:Mountain,hall:IndoorPlan){
  const {first,last,left,right,yaw}=hall
  const at=(d:number,c:number,y:number)=>hall.point(d,c,y,world.atlas.datum)
  const long=last-first,width=right-left
  const ceiling=clamp(width*.186,15,25)
  const rows=Math.ceil(long/15.8),cols=Math.max(4,Math.ceil(width/12))
  const frame=new Parts(),barriers=new Parts(),lights=new Parts()
  const panel=murals(world,hall,ceiling)
  const ceilingY=(t:number)=>ceiling+roofRise(t)
  const pad=(d:number,c:number,h:number,w:number,b:number,depth:number,color:number)=>{
    const [x,y,z]=at(d,c,h)
    barriers.block(x,y,z,w,b,depth,yaw,color)
  }

  for(let row=0;row<=rows;row++){
    const u=row/rows,d=mix(first,last,u)
    for(const c of [left+.22,right-.22]){
      const [x,y,z]=at(d,c,ceiling/2)
      frame.block(x,y,z,.62,ceiling,.68,yaw,steel)
      pad(d,c,1.42,.83,2.97,.94,row%5===0?0xf08047:blue)
      if(row===rows)continue
      const e=mix(first,last,(row+1)/rows)
      barriers.plank(at(d,c,.52),at(e,c,.52),1.27,1.54,row%4===0?0x0f728f:blue)
      barriers.plank(at(d,c,1.36),at(e,c,1.36),1.34,.14,pale)
    }
    for(let col=0;col<=cols;col++){
      const v=col/cols,c=mix(left,right,v),height=ceilingY(v)
      const h=height-1.38
      frame.beam(at(d,c,h),at(d,c,height),.14,steel)
      if(row===0||row===rows){
        const [x,y,z]=at(d,c,height*.5)
        frame.block(x,y,z,.48,height,.47,yaw,steel)
      }
      if(row<rows){
        const e=mix(first,last,(row+1)/rows)
        frame.beam(at(d,c,height-.27),at(e,c,height-.27),.24,steel)
        if(col<cols){
          const centre=mix(left,right,(col+.5)/cols)
          // One insulated white roof panel per structural bay.
          frame.plank(at(d,centre,height+.37),at(e,centre,height+.37),width/cols+.15,1.87,0xdceaf2)
          if((row+col)%2===0){
            const y=h-.46
            const a=at(mix(d,e,.32),centre,y),b=at(mix(d,e,.68),centre,y)
            frame.beam(at(mix(d,e,.32),centre,height),a,.085,steel)
            frame.beam(at(mix(d,e,.68),centre,height),b,.085,steel)
            lights.plank(a,b,1.14,.28,0xfaffff)
            world.atlas.lamps.push(at((d+e)*.5,centre,y-.13))
          }
        }
      }
      if(col===cols)continue
      const c1=mix(left,right,(col+1)/cols),h1=ceilingY((col+1)/cols)
      frame.beam(at(d,c,h),at(d,c1,h1-1.38),.19,steel)
      frame.beam(at(d,c,height-.43),at(d,c1,h1-.43),.24,steel)
      for(let k=0;k<4;k++){
        const a=k/4,b=(k+1)/4
        frame.beam(
          at(d,mix(c,c1,a),mix(height,h1,a)-(k%2?.44:1.37)),
          at(d,mix(c,c1,b),mix(height,h1,b)-(k%2?1.37:.44)),.11,steel,
        )
      }
    }
  }
  for(const d of [first+.5,last-.5]){
    pad(d,(left+right)*.5,.65,width-.5,1.85,1.14,blue)
    pad(d,(left+right)*.5,1.62,width-.5,.13,1.16,pale)
    for(let k=-1;k<=1;k++){
      const c=(left+right)*.5+k*6
      const [x,y,z]=at(d,c,2.85)
      frame.block(x,y,z,5.6,4.3,1.01,yaw,0x38627c)
      frame.block(x,y+2.38,z,6.1,.37,1.45,yaw,pale)
    }
  }
  const material=new MeshLambertMaterial({vertexColors:true,side:DoubleSide,emissive:0x233340})
  const bulb=new MeshLambertMaterial({vertexColors:true,emissive:0xcaf7ff})
  const shell=frame.attach(world,'Hall_Trusses',material)!
  const lamps=lights.attach(world,'Hall_Lights',bulb)!
  shell.castShadow=lamps.castShadow=false
  shell.receiveShadow=lamps.receiveShadow=false
  barriers.attach(world,'Hall_Padding',material)
  const base=world.globalLight!
  const tint=new Color(0xeff7ff)
  world.globalLight=(range,close)=>{
    base(range,close)
    const inside=range<Math.min(116,width*1.15)||world.scene.userData.ride
    panel.visible=shell.visible=lamps.visible=!!inside
    if(inside){
      world.sun.color.copy(tint)
      world.sun.intensity=1.47
      world.sky.color.setHex(0xe4f5ff)
      world.sky.groundColor.setHex(0xadc3d9)
      world.sky.intensity=1.76
      world.night.value=.08
    }
  }
}
