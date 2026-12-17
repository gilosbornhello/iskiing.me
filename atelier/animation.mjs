/** Sample the same physics and joint matrices as the WebGL player. Stored in
 * Blender's local millimetric scale, with a continuous quaternion hemisphere.
 * Format is little-endian f32 rows: frame, legs[x y z w qx qy qz], upper[...]. */
import { open,writeFile } from 'node:fs/promises'
import { Matrix4,Mesh,Quaternion,Vector3 } from 'three'
import { atlas,skiers,snow,field } from './site.mjs'
import { CameraRig } from '../src/scene/camera.ts'
import { Carrier } from '../src/scene/motion.ts'
import { Way } from '../src/scene/field.ts'
import { stance } from '../src/scene/pose.ts'

const root='build/yunding/'
const lower=new Matrix4(),upper=new Matrix4(),q=new Quaternion()
const position=new Vector3(),scale=new Vector3()
const meta=[],binary=await open(root+'poses.f32','w')
let offset=0

function write(target,m,previous){
  m.decompose(position,q,scale)
  if(Math.abs(scale.x-1)>.00001||!Number.isFinite(q.w))throw Error('Invalid pose')
  const sign=previous.dot(q)<0?-1:1
  previous.set(q.x*sign,q.y*sign,q.z*sign,q.w*sign)
  // Three +X north, +Y up, +Z east to Blender +X north, +Y west, +Z up.
  target.push(.001*position.x,-.001*position.z,.001*position.y,
    previous.w,previous.x,-previous.z,previous.y)
}

globalThis.matchMedia??=()=>({matches:false})
const shots=[]
const camera=new CameraRig(new Mesh(snow),field)
camera.reduced=true
camera.resize(1800,1200)
const toZup=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI/2)
function follow(guest,name,subject){
  const previous=new Quaternion()
  const frames=[]
  const shot={name,subject,frames}
  shots.push(shot)
  camera.follow(guest)
  return {
    sample(t){
      camera.update(0,true)
      const p=camera.camera.position
      // Three.js and Blender cameras look down the same local -Z axis.
      q.multiplyQuaternions(toZup,camera.camera.quaternion)
      const sign=previous.dot(q)<0?-1:1
      previous.set(q.x*sign,q.y*sign,q.z*sign,q.w*sign)
      frames.push([t,p.x*.001,-p.z*.001,p.y*.001,previous.w,previous.x,previous.y,previous.z])
    },
    shift(phase){ for(const f of frames)f[0]+=1-phase }
  }
}

for(const route of atlas.routes){
  let n=0
  for(const r of skiers(route)){
    const a=new Quaternion(),b=new Quaternion(),data=[]
    const initial=r.progress
    r.progress=0
    r.lap=0
    r.pose()
    const every=route.level==='park'?(route.id==='PGS'||r.cross?2:1):route.id==='ZP'?2:5
    const film=route.id==='1A'?n===1:route.level==='park'&&n===0
    const lens=film?follow(r,route.id+' · '+route.name,r.name+' · '+String(n).padStart(2,'0')+' · '+r.lowerAsset):null
    const phase=r.timeAt(initial)*24
    function sample(t){
      stance(r,1,lower,upper)
      data.push(t)
      write(data,lower,a)
      write(data,upper,b)
      lens?.sample(t)
    }
    sample(0)
    for(let i=1;i<24*1200;i++){
      r.advance(1/24)
      const after=r.progress+r.lap
      if(after>=1){
        const end=r.timeAt(1)*24
        r.progress=1
        r.pose()
        if(end-data[data.length-15]>.001)sample(end)
        break
      } else if(i%every===0)sample(i)
    }
    if(r.lap!==1 || !(phase>0))throw Error('Incomplete track '+r.name)
    for(let i=0;i<data.length;i+=15)data[i]+=1-phase
    lens?.shift(phase)
    const rows=data.length/15
    meta.push({id:r.name,n:n++,lower:r.lowerAsset,upper:r.upperAsset,offset,rows})
    const chunk=Float32Array.from(data)
    await binary.writeFile(new Uint8Array(chunk.buffer))
    offset+=rows
  }
}
await binary.close()
const line=atlas.lifts.find(l=>l.id==='1')
const cabin=new Carrier(line,new Way(line.loop,true),10)
const lens=follow(cabin,'L1 · 混合索道','Line 1 · 11')
const length=cabin.path.length/cabin.speed*24
for(let i=0;i<length;i+=3){
  if(i)cabin.advance(3/24)
  lens.sample(1+i)
}
cabin.progress=10/line.count
cabin.advance(0)
lens.sample(1+length)
await writeFile(root+'shots.json',JSON.stringify(shots))
console.log(shots.length,'follow cameras')
await writeFile(root+'poses.json',JSON.stringify(meta))
console.log(meta.length,'animated guests,',offset,'joint samples')

