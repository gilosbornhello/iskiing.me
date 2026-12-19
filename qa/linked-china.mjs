import { modelIds } from '../src/data/series.ts'
import { exhibits } from '../src/data/exhibits.generated.ts'
import { simulate } from './simulate.mjs'

const ids=process.env.ONLY?.split(',')||modelIds
const summary={trips:0,legs:0,lifts:0,falls:0,meters:0}
for(const id of ids){
  const stats=simulate(id,exhibits[id],!process.env.DESKTOP,process.env.CARVE?'carve':'linked')
  for(const k of Object.keys(stats))summary[k]+=stats[k]
}
console.log(summary)
