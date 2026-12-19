/** Downloadable counterpart of the world directory. Use --preview only while
 * assembling local candidates. A release must match the qualified programmes. */
import { strict as assert } from 'node:assert'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { byCountry, collections } from '../../src/data/series.ts'
import { exhibits } from '../../src/data/exhibits.generated.ts'
import { launches } from '../../src/data/starts.generated.ts'
import { stories } from '../../src/data/stories.ts'
import { cruise, scene, carveLink } from '../../src/data/featured.ts'
import { validAreaId } from '../../src/global/catalog.ts'

const site='https://www.iskiing.me/'
const file=path=>new URL('../../'+path,import.meta.url)
const json=path=>JSON.parse(readFileSync(file(path),'utf8'))
const output='public/lodge/resorts.csv'

// Keep one line per record and escape formulas even after compatibility
// normalization (for example full-width equals signs in source labels).
export function csvCell(value){
  const text=String(value??'').replace(/[\r\n\t]+/g,' ').trim()
  const formula=/^[\s\p{Cc}\p{Cf}]*[=+@-]/u.test(text.normalize('NFKC'))
  return '"'+(formula?"'":'')+text.replaceAll('"','""')+'"'
}

export function catalogue({preview=false}={}){
  const source=json('public/global/catalog.json')
  const {date,rows}=json('public/lodge/world.json')
  assert.equal(date,source.date)
  const areas=new Map(source.areas.map(a=>[a.id,a])) // excludes combined and synthetic scenes
  const stops=new Map(rows.map(a=>[a.id,a]))
  assert.equal(stops.size,rows.length,'Duplicate entry in world.json')
  if(!preview){
    const originals=Object.values(collections).flat().filter(id=>!exhibits[id].simulation)
    assert(existsSync(file('atelier/world/verified.json')),'Run atelier/world/assemble.mjs after the simulations finish')
    const verified=json('atelier/world/verified.json')
    assert.deepEqual(new Set([...originals,...Object.keys(verified)]),new Set(stops.keys()),
      'Run the world simulations and assemble the verified directory before publishing')
  }

  const table=[['雪场名称（中文优先）','地图原名','国家和地区','地区码','省州或地区','雪道段数','上山线数',
    '其中空中索道','图上雪道里程 km','高差 m','自动跟滑','自动环游','展播','单板刻滑','雪道图','场内地图',
    '三维沙盘','其他名称','雪场编号','快照日期','数据来源与许可']]
  for(const [code,ids] of byCountry)for(const id of ids){
    const a=areas.get(id),stop=stops.get(id)
    assert(validAreaId(id)&&a?.named&&a.dem&&!a.simulation&&a.runs>0&&a.lifts>0,id+' missing surveyed area')
    assert(stop?.name&&stop.riders>0&&stop.carriers>0&&stop.code===code,id+' missing directory entry')
    for(const key of ['code','country','region','runs','lifts','km','drop'])assert.equal(stop[key],a[key],id+' '+key)
    const program=exhibits[id]??json('public/resorts/'+id+'/program.json')
    if(!exhibits[id]){
      assert.equal(program.id,id)
      assert.equal(program.date,date,id+' programme date')
    }
    assert.equal(stop.plan,program.plan,id+' itinerary changed')
    assert(stop.plan?.includes(',L'),id+' missing uphill leg')
    const launch=exhibits[id]?(launches[id]??[stories[id].paths[0],0]):program.launch
    assert.deepEqual(stop.launch,launch,id+' opening changed')
    // The map can supply a multilingual label alongside its short local name.
    const original=a.aliases.find(s=>s.includes(',')&&s.split(/,\s*/).includes(a.local))||a.local
    const other=[stop.name,...original.split(/,\s*/)].includes(stop.english)?'':stop.english
    table.push([stop.name,original,a.country,code,a.region,a.runs,a.lifts,stop.aerial,a.km,a.drop,
      site+cruise(id,stop.plan),site+scene('loop',id),site+scene('show',id),site+carveLink(id,stop.launch),
      site+scene('plan',id),site+scene('mountain',id),site+scene('resort',id),other,id,date,site+'global/credits.html'])
    stops.delete(id)
  }
  assert.equal(stops.size,0,'Unlisted entries in world.json')
  return '\uFEFF'+table.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
}

if(import.meta.main){
  const preview=process.argv.includes('--preview'),check=process.argv.includes('--check')
  const text=catalogue({preview})
  if(check)assert(readFileSync(file(output),'utf8')===text,'Rebuild '+output+' with node --import tsx atelier/world/catalogue.mjs')
  else writeFileSync(file(output),text)
  console.log(preview?'Preview':'Verified',check?'checked':'wrote',output,text.split('\r\n').length-2,'resorts')
}
