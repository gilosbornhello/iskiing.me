/** The trajectory of a carving board can rise even if the centreline drops.
 * Test alternative positions with the full lateral steering controller before
 * repeating the end-to-end qualification. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { simulate } from '../../qa/simulate.mjs'
import { exhibitAreas, load } from '../../qa/global-harness.mjs'
import { installProgram } from '../../src/data/world-program.ts'
import { profile, measure } from '../camera-marks.mjs'
import { work, shard, motion } from './selection.mjs'

const ids=JSON.parse(readFileSync(work+'/picks.json'))
for(const id of shard(ids)){
  const path=work+'/'+id+'.json'
  const proof=work+'/'+id+'.test.json'
  if(!existsSync(proof)||!JSON.parse(readFileSync(proof)).error?.includes('opening eight seconds'))continue
  const program=JSON.parse(readFileSync(path))
  const area=exhibitAreas.find(a=>a.id===id)
  const models=[load(area,true),load(area,false)]
  const options=[]
  try{
    for(const [i,key] of Array.from(new Set(program.story.paths)).entries()){
      const lines=models.map(m=>profile(m,key))
      for(let d=0;d<lines[0].length-220;d+=14){
        const at=Number((d/lines[0].length).toFixed(5))
        const m=measure(lines,at)
        if(m.rise>.2||m.slope<.065||m.pitch>.75||m.remaining<13)continue
        const cost=m.rise*5+Math.abs(m.slope-.15)*4+i*.25+at*3+Math.max(0,590-(lines[0].length-d))*.004
        options.push({key,at,cost})
      }
    }
  }finally{for(const m of models)m.field.geometry.dispose()}
  const [riders,carriers]=motion[id]
  const record={riders,carriers,plan:program.plan}
  let ok=false
  for(const {key,at} of options.sort((a,b)=>a.cost-b.cost).slice(0,32)){
    program.launch=[key,at]
    installProgram(program)
    try{
      for(const touch of [true,false])simulate(id,record,touch,'opening')
    }catch(e){if(e.code==='ERR_ASSERTION')continue;throw e}
    writeFileSync(path,JSON.stringify(program))
    ok=true
    break
  }
  console.log(id,ok?program.launch:'replace')
}
