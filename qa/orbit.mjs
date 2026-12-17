/** Project the entire exported site at regular angles during a full automatic rotation. */
import {Mesh,Vector3,Matrix4} from 'three'
import {strict as assert} from 'node:assert'
import {field,snow,geometry,meshes} from '../atelier/site.mjs'
import {CameraRig} from '../src/scene/camera.ts'

globalThis.matchMedia??=()=>({matches:false})
const sizes=[[320,568],[390,844],[667,375],[768,1024],[1024,768],[1440,900],[1920,1080],[2560,1080]]
const shapes=[snow,...Array.from(meshes).filter(([name])=>/^(IceCore|Lodge_|Ropeway_|Venue_|Carpet_|Summit_|Wayfinding)/.test(name))
  .map(([,node])=>geometry(node))].map(g=>g.getAttribute('position'))
const v=new Vector3(),m=new Matrix4()
const step=1/20
for(const [width,height] of sizes){
  const rig=new CameraRig(new Mesh(snow),field)
  rig.resize(width,height)
  for(let n=0;n<60;n++)rig.update(step,false)
  const start=rig.current.yaw,dist=rig.current.radius
  rig.spinning=true
  let ticks=0,hits=0,angle=0
  const edges=[1,1,1,1]
  while(angle<=360){
    rig.update(step,true)
    ticks++
    assert(ticks<1800,'Incomplete rotation')
    if((rig.current.yaw-start)*180/Math.PI<angle)continue
    m.multiplyMatrices(rig.camera.projectionMatrix,rig.camera.matrixWorldInverse)
    for(const positions of shapes){
      for(let i=0;i<positions.count;i++){
        v.fromBufferAttribute(positions,i).applyMatrix4(m)
        edges[0]=Math.min(edges[0],1+v.x)
        edges[1]=Math.min(edges[1],1-v.x)
        edges[2]=Math.min(edges[2],1-v.y)
        edges[3]=Math.min(edges[3],1+v.y)
        hits++
      }
    }
    angle+=5
  }
  const margin=edges.map((d,i)=>Math.floor(d*(i<2?width:height)/2))
  console.log(width,height,hits,'min pixels, left right top bottom',...margin)
  assert(margin.every(x=>x>=0),width+' × '+height+' automatic orbit clips model')
  rig.zoom(.08)
  assert(rig.goal.radius<dist*.15&&!rig.spinning)
  for(let n=0;n<60;n++)rig.update(step,false)
  const y=rig.current.yaw
  for(let i=0;i<48;i++){
    rig.orbit(-Math.PI/24,.003)
    rig.update(step,false)
  }
  for(let i=0;i<60;i++)rig.update(step,false)
  assert(Math.abs(rig.current.yaw-y-2*Math.PI)<.001)
  rig.zoom(1000)
  assert(rig.goal.radius>dist)
  rig.home()
  for(let i=0;i<60;i++)rig.update(step,false)
  assert(Math.abs(rig.current.radius-dist)<.1)
}
