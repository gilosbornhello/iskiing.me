// Audit the default chase camera or first metre of the eye view against the decoded GLB.
// No app test hooks or hidden camera controls are used.
import { Matrix4, Mesh, Quaternion, Ray, Vector3 } from 'three'
import { readFile } from 'node:fs/promises'
import { Way } from '../src/scene/field.ts'
import { CameraRig } from '../src/scene/camera.ts'
import { Carrier } from '../src/scene/motion.ts'
import { atlas, base, meshes, snow, skiers, geometry, field } from '../atelier/site.mjs'

globalThis.matchMedia ??= ()=>({matches:false})
const width=Number(process.argv[2]||1440),height=Number(process.argv[3]||900)
const camera=new CameraRig(new Mesh(snow),field)
camera.resize(width,height)
camera.presentation=!!process.env.SHOWCASE

const tiles = new Map(), f = v=>Math.floor(v/18)
for(const [name,node] of meshes) {
  if(!/^(Ropeway|Venue|Carpet|Lodge|Summit|Wayfinding)/.test(name))continue
  const geo=geometry(node)
  const pos=geo.getAttribute('position')
  const idx=geo.getIndex().array
  const vertices=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i))
  for(let i=0;i<idx.length;i+=3) {
    const a=vertices[idx[i]],b=vertices[idx[i+1]],c=vertices[idx[i+2]]
    const triangle={a,b,c,name,low:Math.min(a.y,b.y,c.y),high:Math.max(a.y,b.y,c.y)}
    for(let x=f(Math.min(a.x,b.x,c.x));x<=f(Math.max(a.x,b.x,c.x));x++)
      for(let z=f(Math.min(a.z,b.z,c.z));z<=f(Math.max(a.z,b.z,c.z));z++){
        const tile=x*2048+z
        if(!tiles.has(tile))tiles.set(tile,[])
        tiles.get(tile).push(triangle)
      }
  }
}
// Instance the high-detail vegetation using the same compact transforms as WebGL.
const bytes=await readFile(base+'forest.bin')
const pop=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2)
const localRay=new Ray(),localPoint=new Vector3(),axis=new Vector3(0,1,0)
const canopy=new Map(),samples=[]
for(let i=0;i<7;i++){
  const geo=geometry(meshes.get(i<4?'Tree'+i:'Rock'+(i-4)))
  const pos=geo.getAttribute('position')
  samples.push({bounds:geo.boundingBox,indices:geo.index.array,points:Array.from({length:pos.count},(_,k)=>new Vector3().fromBufferAttribute(pos,k))})
}
for(let i=0;i<pop.length;i+=7){
  const root=new Vector3(pop[i]/16-1920,pop[i+2]/32,1600-pop[i+1]/16)
  const kind=pop[i+3],h=pop[i+4]/100,w=h*pop[i+6]/1000
  const q=new Quaternion().setFromAxisAngle(axis,pop[i+5]/1000)
  const inv=new Matrix4().compose(root,q,new Vector3(w,h,w)).invert()
  const key=f(root.x)*2048+f(root.z)
  if(!canopy.has(key))canopy.set(key,[])
  canopy.get(key).push({root,kind,inv,index:i/7,h,w})
}

function covered(eye,subject,range){
  const low=Math.min(eye.y,subject.y),high=Math.max(eye.y,subject.y)
  for(let x=f(Math.min(eye.x,subject.x)-13);x<=f(Math.max(eye.x,subject.x)+13);x++)
    for(let z=f(Math.min(eye.z,subject.z)-13);z<=f(Math.max(eye.z,subject.z)+13);z++){
      const cell=canopy.get(x*2048+z)
      if(!cell)continue
      for(const {root,inv,kind,index,h,w} of cell){
        if(root.y+h*1.15<low||root.y-h*.85>high)continue
        const {bounds,indices,points}=samples[kind]
        localRay.copy(ray).applyMatrix4(inv)
        if(!localRay.intersectsBox(bounds))continue
        const limit=localPoint.copy(subject).applyMatrix4(inv).distanceTo(localRay.origin)*(1-.25/range)
        for(let i=0;i<indices.length;i+=3){
          if(localRay.intersectTriangle(points[indices[i]],points[indices[i+1]],points[indices[i+2]],false,hit)
            && hit.distanceTo(localRay.origin)<limit)return (kind<4?'tree':'rock')+index
        }
      }
    }
  return null
}
const ray=new Ray(),hit=new Vector3(),target=new Vector3()
function sight(eye,subject) {
  ray.origin.copy(eye)
  ray.direction.subVectors(subject,eye)
  const range=ray.direction.length()
  ray.direction.normalize()
  for(let d=.1;d<range-.2;d+=.85){
    ray.at(d,hit)
    if(field.at(hit.x,hit.z)>hit.y)return 'ground'
  }
  for(let x=f(Math.min(eye.x,subject.x));x<=f(Math.max(eye.x,subject.x));x++)
    for(let z=f(Math.min(eye.z,subject.z));z<=f(Math.max(eye.z,subject.z));z++) {
      const tile=tiles.get(x*2048+z)
      if(!tile)continue
      for(const {a,b,c,name,low,high} of tile) {
        if(low>Math.max(eye.y,subject.y)||high<Math.min(eye.y,subject.y))continue
        if(ray.intersectTriangle(a,b,c,false,hit)&&eye.distanceTo(hit)<range-.25)return name
      }
    }
  return covered(eye,subject,range)
}
let sum=0,blocked=0,off=0
const eyeTest=process.env.EYES==='1'
const speed=Number(process.env.SIM_RATE||1)
let lowest=Infinity,where=''
const tags={}
if(eyeTest)camera.eye(true)
for(const route of [...atlas.routes,...atlas.lifts]) {
  if(route.id==='T')continue
  const lift=!!route.loop
  const guests=lift?[new Carrier(route,new Way(route.loop,true),0)]:skiers(route)
  if(eyeTest&&route.type==='mixed')guests.push(new Carrier(route,new Way(route.loop,true),1))
  for(const guest of (process.env.FULL||eyeTest)?guests:guests.slice(0,1)) {
  const cap=lift?route.upEnd:1
  const length=lift?guest.path.length*cap:guest.distance
  const n=Math.ceil(length/(eyeTest?.75:1.7)), dt=length/n/(guest.maxSpeed||guest.speed)
  let xx=0,yy=0,hidden=[]
  guest.progress=0
  if(lift)guest.advance(0)
  else guest.pose()
  camera.follow(guest)
  camera.update(3,false)
  for(let i=0;i<=n;i++) {
    guest.progress=cap*i/n
    if(lift)guest.advance(0)
    else guest.pose()
    const seconds=eyeTest&&!lift&&i>0?guest.timeAt(i/n)-guest.timeAt((i-1)/n):dt
    camera.update(seconds/speed,true)
    if(eyeTest){
      const from=camera.camera.position
      camera.camera.getWorldDirection(target).multiplyScalar(1.25).add(from)
      const gap=from.y-field.at(from.x,from.z)
      if(gap<lowest){lowest=gap;where=route.id+' at '+Math.round(i/n*length)+' m'}
    }else{
      target.copy(guest.pos)
      target.y+=lift?-2.:1.
    }
    sum++
    const ob=sight(camera.camera.position,target)
    if(ob){
      blocked++
      hidden.push(Math.round(i/n*length))
      tags[ob]=(tags[ob]||0)+1
    }
    target.project(camera.camera)
    xx=Math.max(xx,Math.abs(target.x))
    yy=Math.max(yy,Math.abs(target.y))
    if(Math.max(Math.abs(target.x),Math.abs(target.y))>.86)off++
  }
  if(hidden.length||xx>.66||yy>.65||process.env.VERBOSE)
    console.log(route.id,Math.round(length),xx.toFixed(2),yy.toFixed(2),'hits',hidden.length,'at',hidden.slice(0,26).join(','))
  }
}
console.log(width,height,{sum,blocked,off,tags})
if(eyeTest)console.log('First-person lens minimum clearance at '+speed+'x',lowest.toFixed(3),'m',where)
if(off || blocked || (eyeTest&&lowest<.25))process.exitCode=1
