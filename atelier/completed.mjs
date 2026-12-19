/** Homepage figures come from complete exhibits. The search catalogue has a
 * different purpose and includes overlapping passes and survey-only areas. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { catalog, siteData } from '../qa/global-harness.mjs'
import { stories } from '../src/data/stories.ts'
import { exhibits, snapshot } from '../src/data/exhibits.generated.ts'
import { collections } from '../src/data/series.ts'
import { createHash } from 'node:crypto'

assert.equal(catalog.date,snapshot)
const auditPath='atelier/world/verified.json'
const verified=existsSync(auditPath)?JSON.parse(readFileSync(auditPath)):{}
const old=Object.values(collections).flat().filter(id=>!exhibits[id].simulation)
const byId=new Map(catalog.areas.map(a=>[a.id,a]))
const refs=new Set(), countries=new Set()
let runs=0, lifts=0
const ids=[...old,...Object.keys(verified)]
assert.equal(new Set(ids).size,ids.length)
for(const id of ids){
  const area=byId.get(id)
  assert(area&&!area.simulation&&area.named&&area.runs&&area.lifts,id)
  const base='public/resorts/'+id+'/'
  const atlas=JSON.parse(readFileSync(base+'atlas.json'))
  assert.equal(atlas.exhibit.id,id)
  assert.equal(atlas.routes.length,area.runs)
  assert.equal(atlas.lifts.length,area.lifts)
  for(const item of ['cover','thumb','locator'])assert(readFileSync(base+item+'.webp').toString('ascii',8,12)==='WEBP',id)
  const data=siteData(id)
  const origin=new Set([...data.r,...data.l].flatMap(row=>row[7]))
  assert(origin.size,id)
  for(const way of origin){
    assert(!refs.has(way),id+' shares source geometry '+way)
    refs.add(way)
  }
  if(verified[id]){
    const hash=createHash('sha256').update(readFileSync('public/global/sites/'+id+'.bin')).update(readFileSync(base+'program.json')).digest('hex')
    assert.equal(hash,verified[id],id+' needs a new simulation check')
  }else{
    assert(stories[id]?.paths.length===8&&stories[id].lifts.length===3&&exhibits[id]?.plan.includes(',L'),id)
  }
  countries.add(area.code)
  runs+=area.runs
  lifts+=area.lifts
}
const stats={date:snapshot,countries:countries.size,total:ids.length,runs,lifts}
const out='src/data/completed.json'
const bytes=JSON.stringify(stats)+'\n'
if(process.argv.includes('--check'))assert.equal(readFileSync(out,'utf8'),bytes,'Rebuild the homepage totals')
else writeFileSync(out,bytes)
console.log('Complete exhibits',stats)
