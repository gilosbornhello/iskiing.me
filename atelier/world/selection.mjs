/** Selection is deterministic for a fixed snapshot. The original collections
 * retain their own order, translations and playlists. Never count a second
 * pass over the same OSM way as a new place to ski. */
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { catalog, siteData } from '../../qa/global-harness.mjs'
import { modelIds, collections } from '../../src/data/series.ts'

export const baseline=Object.values(collections).flat().filter(id=>!id.startsWith('nz-'))
export const target=1000
export const motion=JSON.parse(readFileSync('public/lodge/motion.json')).rows
export const work='build/world/'+catalog.date
export function references(id){
  const data=siteData(id)
  return new Set([...data.r,...data.l].flatMap(row=>row[7]))
}
export function independent(){
  const ways=new Set(), names=new Set()
  const add=area=>{
    const refs=references(area.id)
    const name=area.code+'/'+area.local.normalize('NFKC').toLowerCase().replace(/[\s.'’_-]/g,'')
    if(names.has(name)||[...refs].some(ref=>ways.has(ref)))return false
    for(const ref of refs)ways.add(ref)
    names.add(name)
    return true
  }
  for(const id of baseline)assert(add(siteData(id).area),id+' repeats a featured area')
  return add
}

function eligible(a){
  return a.named && a.dem && !a.indoor && a.code!=='NZ' && !modelIds.includes(a.id) &&
    a.lifts>0 && a.runs>=4 && a.longest>=400 && a.drop>70 && motion[a.id]?.[1] &&
    !/closed|disused|abandon|停业|閉鎖|废弃|休業|计划|即将|在建/i.test(a.name+' '+a.local)
}

// Balance scale and relief with breadth. Include small local hills in countries
// that have few mapped lifts. A bonus is not a guarantee of a usable circuit.
export function score(a){
  const [, ,aerial]=motion[a.id]
  return Math.log1p(a.km)*18 + Math.log1p(a.drop/100)*8 +
    Math.log1p(a.runs)*4 + Math.log1p(aerial)*4 + (aerial?7:0) +
    a.grades.slice(0,3).filter(Boolean).length*2
}
export const candidates=catalog.areas.filter(eligible).sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id,'en'))
export function shard(list){
  const count=Number(process.env.SHARDS||1), part=Number(process.env.SHARD||0)
  assert(Number.isInteger(count)&&Number.isInteger(part)&&part>=0&&part<count)
  const subset=process.env.ONLY?.split(',')
  return list.filter(row=>!subset||subset.includes(row.id??row)).filter((_,i)=>i%count===part)
}
