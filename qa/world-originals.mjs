/** Exercise every original independently mapped resort on both device profiles. */
import { strict as assert } from 'node:assert'
import { exhibits } from '../src/data/exhibits.generated.ts'
import { worldIds } from '../src/data/series.ts'
import { simulate } from './simulate.mjs'

const originals=worldIds.filter(id=>exhibits[id])
const selected=originals.filter((_,i)=>i%Number(process.env.SHARDS||1)===Number(process.env.SHARD||0))
const summary={trips:0,legs:0,lifts:0,falls:0,meters:0}
for(const id of selected)for(const touch of [true,false]){
  const stats=simulate(id,exhibits[id],touch,'all',()=>{})
  assert.equal(stats.trips,3)
  assert.equal(stats.falls,0,id)
  for(const k of Object.keys(stats))summary[k]+=stats[k]
  console.log(id,touch?'mobile':'desktop',stats.meters)
}
console.log(summary)
