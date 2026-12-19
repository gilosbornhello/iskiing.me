/** Test the six real ride paths per new mountain. A cached verdict refers to
 * the exact programme. Force a fresh pass after physics changes. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { simulate } from '../../qa/simulate.mjs'
import { installProgram } from '../../src/data/world-program.ts'
import { work, shard, motion } from './selection.mjs'

const ids=JSON.parse(readFileSync(work+'/picks.json'))
for(const id of shard(ids)){
  const text=readFileSync(work+'/'+id+'.json')
  const path=work+'/'+id+'.test.json'
  const signature=createHash('sha256').update(text).digest('hex')
  if(process.env.RESUME&&existsSync(path)&&JSON.parse(readFileSync(path)).signature===signature)continue
  const program=JSON.parse(text)
  installProgram(program)
  const [riders,carriers]=motion[id]
  const record={riders,carriers,plan:program.plan}
  let result={signature,id}
  try{
    for(const device of ['mobile','desktop']){
      const stats=simulate(id,record,device==='mobile','all',()=>{})
      assert.equal(stats.trips,3)
      assert.equal(stats.falls,0,'automatic fall')
      result[device]=stats
    }
    console.log(id,result.mobile.meters,result.desktop.meters)
  }catch(error){
    if(error.code!=='ERR_ASSERTION')throw error
    result.error=error.message
    console.error(id,result.error)
  }
  writeFileSync(path,JSON.stringify(result))
}
