import { strict as assert } from 'node:assert'
import { exhibitAreas } from '../qa/global-harness.mjs'
import { modelIds } from '../src/data/series.ts'
import { renderSheet } from './paper.mjs'

for(const id of process.env.ONLY?.split(',')||modelIds){
  assert(modelIds.includes(id))
  await renderSheet(exhibitAreas.find(a=>a.id===id))
}
