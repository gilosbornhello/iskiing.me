/** Select after the geometry probe. Re-run after the simulation pass to
 * replace any itinerary that could not finish on both meshes. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { candidates, work, score, independent, baseline, target, motion } from './selection.mjs'

const accepted=[], pick=independent(), ranks=new Map()
const reasons=new Map()
const reject=reason=>reasons.set(reason,(reasons.get(reason)??0)+1)
for(const a of candidates){
  const result=JSON.parse(readFileSync(work+'/'+a.id+'.json'))
  if(result.rejected){reject(result.rejected.includes('missing circuit')?'no circuit':result.rejected);continue}
  if(/仅限训练队/.test(a.name)){reject('training only');continue}
  if(!pick(a)){reject('shared name or geometry');continue}
  const rank=(ranks.get(a.code)||0)+1
  ranks.set(a.code,rank)
  const bonus=rank<=2?200:rank<=5?32:rank<=12?13:0
  const focus=a.code==='CN'&&result.descent>=600?80:a.code==='JP'&&rank<=70?40:
    ['ES','CL','AR','JP','KR','AU','LB','MA'].includes(a.code)?12:0
  const variety=Math.log(1+rank/25)*7
  const overall=score(a)+Math.log(result.descent/600+1)*7+bonus+focus-variety
  accepted.push({id:a.id,code:a.code,overall,km:a.km,aerial:motion[a.id][2],descent:result.descent})
}
accepted.sort((a,b)=>b.overall-a.overall||a.id.localeCompare(b.id,'en'))
const size=target-baseline.length
const ok=entry=>{
  const file=work+'/'+entry.id+'.test.json'
  return process.argv.includes('--candidates')||!existsSync(file)||!JSON.parse(readFileSync(file)).error
}
const shortlist=accepted.filter(ok).slice(0,size)
assert.equal(shortlist.length,size)
const ids=shortlist.map(x=>x.id)
writeFileSync(work+'/picks.json',JSON.stringify(ids))
console.log(accepted.length,'usable',Object.fromEntries(reasons))
console.log(ids.length,'new',shortlist.filter(x=>x.aerial).length,'aerial')
console.log('Rejected by simulation',accepted.filter(row=>!ok(row)).map(row=>row.id))
console.log('Pending simulation',ids.filter(id=>!existsSync(work+'/'+id+'.test.json')).length)
console.log(Object.fromEntries(Object.entries(Object.groupBy(shortlist,a=>a.code)).map(([code,list])=>[code,list.length])))
