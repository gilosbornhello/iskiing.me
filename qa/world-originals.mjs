/** Replay the checked-in programmes on both device profiles. Default to the
 * original exhibits. Use --all for the published world directory or ONLY=...
 * for a comma-separated subset. No intermediate generation files required. */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { exhibits } from '../src/data/exhibits.generated.ts'
import { worldIds } from '../src/data/series.ts'
import { installProgram } from '../src/data/world-program.ts'
import { simulate } from './simulate.mjs'

const read=key=>JSON.parse(readFileSync(new URL('../public/'+key,import.meta.url),'utf8'))
const directory=new Map(read('lodge/world.json').rows.map(row=>[row.id,row]))
const ids=process.env.ONLY?.split(',')??worldIds.filter(id=>process.argv.includes('--all')||exhibits[id])
const selected=ids.filter((_,i)=>i%Number(process.env.SHARDS||1)===Number(process.env.SHARD||0))
assert(selected.length>0&&selected.every(id=>directory.has(id)),'Choose a non-empty set of published world areas')
const summary={trips:0,legs:0,lifts:0,falls:0,meters:0}
for(const id of selected){
  const row=directory.get(id)
  if(!exhibits[id]){
    const p=read('resorts/'+id+'/program.json')
    assert.equal(p.id,id)
    assert.equal(p.plan,row.plan)
    assert.deepEqual(p.launch,row.launch)
    installProgram(p)
  }
  for(const touch of [true,false]){
    const stats=simulate(id,row,touch,'all',()=>{})
    assert.equal(stats.trips,3)
    assert.equal(stats.falls,0,id)
    for(const k of Object.keys(stats))summary[k]+=stats[k]
    console.log(id,touch?'mobile':'desktop',stats.meters)
  }
}
console.log(summary)
