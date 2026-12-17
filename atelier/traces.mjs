// Decoded GLB → web simulation → Blender ground units. Float32 rows on stdout.
import { atlas, field, skiers } from './site.mjs'
import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
import { once } from 'node:events'

const schedule=process.argv.includes('--schedule')
const records=[]
let first=0
for(const [id,run] of atlas.routes.entries()) {
  if(schedule)delete run.timing
  for(const [number,r] of skiers(run).entries()) {
    const count=Math.ceil(r.distance*2)
    const stride=schedule?5:6
    const a=new Float32Array(count*stride)
    for(let i=0;i<count;i++){
      const d=i*.5
      r.progress=d/r.distance
      r.pose()
      const {x,y,z}=r.pos
      assert(Number.isFinite(x+y+z) && field.at(x,z)>0,run.id+' at '+d)
      a.set(schedule?[r.progress,r.timeAt(r.progress),x,-z,y]:[id,number,d,x,-z,y],stride*i)
    }
    if(!process.stdout.write(Buffer.from(a.buffer)))await once(process.stdout,'drain')
    records.push({id:run.id,number,first,count,duration:r.timeAt(1),level:run.level,distance:r.distance})
    first+=count
  }
}
if(schedule)await writeFile('build/yunding/pacing.json',JSON.stringify(records))
