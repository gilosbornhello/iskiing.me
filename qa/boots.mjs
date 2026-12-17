/** Sample the actual exported base of both skis or of the board after posing.
 * This is separate from the contact solver, which uses only a few support points. */
import {Vector3,Matrix4} from 'three'
import {atlas,field,skiers,meshes,geometry} from '../atelier/site.mjs'
import {stance} from '../src/scene/pose.ts'

const low=new Matrix4(),upper=new Matrix4(),v=new Vector3()
const soles=new Map()
function base(name){
  if(soles.has(name))return soles.get(name)
  const surface=geometry(meshes.get(name)).attributes.position
  const floor=new Map()
  for(let i=0;i<surface.count;i++){
    const p=new Vector3().fromBufferAttribute(surface,i)
    if(p.y>.16)continue
    const key=p.x.toFixed(4)+','+p.z.toFixed(4)
    if(!floor.has(key)||floor.get(key).y>p.y)floor.set(key,p)
  }
  soles.set(name,[...floor.values()])
  return soles.get(name)
}

for(const gear of ['skis','board']){
  let count=0,below=0,minimum=1,here=''
  for(const run of atlas.routes){
    if(process.env.ONLY&&!process.env.ONLY.split(',').includes(run.id))continue
    let worst=50,where=''
    for(const r of skiers(run)) {
      r.equip(gear)
      const points=base(r.lowerAsset)
      const samples=Math.ceil(r.distance/(run.level==='park'?.075:.6))
      for(let i=0;i<=samples;i++){
        r.progress=i/samples
        r.pose()
        stance(r,1,low,upper)
        let gap=1e4
        for(const p of points) {
          v.copy(p).applyMatrix4(low)
          gap=Math.min(gap,v.y-field.at(v.x,v.z))
        }
        if(!Number.isFinite(gap))throw Error('Invalid gap')
        if(gap<worst){
          worst=gap
          where=run.id+' at '+(r.distance*r.progress).toFixed(2)+' m'
        }
        if(gap<0)below++
        count++
      }
    }
    if(worst<minimum){minimum=worst;here=where}
    if(worst<0||process.env.VERBOSE)console.log(where,worst.toFixed(3))
  }
  console.log({gear,count,lowest:minimum.toFixed(3),here,underSurface:below})
  if(below)process.exitCode=1
}
