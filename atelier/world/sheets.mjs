import { readFileSync, existsSync } from 'node:fs'
import { catalog } from '../../qa/global-harness.mjs'
import { renderSheet } from '../paper.mjs'
import { installProgram } from '../../src/data/world-program.ts'
import { shard } from './selection.mjs'
import { modelIds } from '../../src/data/series.ts'

const ids=JSON.parse(readFileSync('public/lodge/world.json')).rows.map(a=>a.id).filter(id=>!modelIds.includes(id))
for(const id of shard(ids)){
  const dir='public/resorts/'+id+'/'
  if(process.env.RESUME&&existsSync(dir+'atlas.json')&&existsSync(dir+'locator.webp'))continue
  installProgram(JSON.parse(readFileSync(dir+'program.json')))
  await renderSheet(catalog.areas.find(a=>a.id===id))
}
