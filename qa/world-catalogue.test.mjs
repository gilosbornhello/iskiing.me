import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { catalogue, csvCell } from '../atelier/world/catalogue.mjs'
import { byCountry, worldIds } from '../src/data/series.ts'
import { stories, circuits } from '../src/data/stories.ts'
import { catalog } from './global-harness.mjs'

const read=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8')
const csv=read('lodge/resorts.csv')
const directory=JSON.parse(read('lodge/world.json'))

// All cells are quoted, including those with embedded commas or quotes.
function parse(line){
  const fields=Array.from(line.matchAll(/(?:^|,)"((?:[^"]|"")*)"/g))
  assert.equal(fields.map(m=>m[0]).join(''),line)
  return fields.map(m=>m[1].replaceAll('""','"'))
}

test('Resort labels cannot add cells, records or spreadsheet formulas',()=>{
  for(const prefix of ['=',' +','-','@','\t=','\n-','\u200b@','＝','＋','－','＠']){
    const [name]=parse(csvCell(prefix+'1+2'))
    assert(name.startsWith("'"))
    assert.doesNotMatch(name,/[\r\n\t]/)
  }
  assert.deepEqual(parse([csvCell('A","=1'),csvCell('雪\r\n山'),csvCell(0)].join(',')),['A","=1','雪 山','0'])
})

test('The UTF-8 download covers each surveyed world stop once in country order',()=>{
  assert(csv.startsWith('\uFEFF')&&csv.endsWith('\r\n'))
  assert(csv===catalogue({preview:true}),'Regenerate public/lodge/resorts.csv')
  const [header,...rows]=csv.slice(1,-2).split('\r\n').map(parse)
  assert.equal(new Set(header).size,header.length)
  const stops=new Map(directory.rows.map(a=>[a.id,a]))
  const areas=new Map(catalog.areas.map(a=>[a.id,a]))
  const ids=rows.map(row=>row[header.indexOf('雪场编号')])
  assert.deepEqual(ids,[...byCountry.values()].flat())
  assert.equal(new Set(ids).size,rows.length)
  assert.deepEqual(new Set(ids),new Set(worldIds))
  for(const values of rows){
    assert.equal(values.length,header.length)
    const row=Object.fromEntries(header.map((k,i)=>[k,values[i]]))
    const id=row['雪场编号'],a=areas.get(id),stop=stops.get(id)
    assert(a?.named&&!a.simulation&&a.dem&&a.runs&&a.lifts,id)
    assert.equal(row['雪场名称（中文优先）'],stop.name)
    assert(row['地图原名'].includes(a.local),id)
    assert.equal(row['国家和地区'],a.country)
    assert.equal(row['地区码'],a.code)
    assert.equal(row['快照日期'],catalog.date)
    assert.equal(+row['雪道段数'],a.runs)
    assert.equal(+row['上山线数'],a.lifts)
    const atlas=JSON.parse(read('resorts/'+id+'/atlas.json'))
    assert.equal(atlas.exhibit.id,id)
    const slopes=new Set(atlas.routes.map(r=>r.id))
    const lifts=new Set(atlas.lifts.map(l=>'L'+l.id))
    assert.equal(slopes.size,a.runs)
    assert.equal(lifts.size,a.lifts)
    // Check all guides including those that load only on demand. These are
    // the references from which the renderer builds its 18 chapters.
    const guide=stories[id]?{story:stories[id],pair:circuits[id]}:JSON.parse(read('resorts/'+id+'/program.json'))
    if(!stories[id]){
      assert.equal(guide.v,1)
      assert.equal(guide.date,catalog.date)
      assert.equal(guide.id,id)
      assert.equal(guide.plan,stop.plan)
      assert.deepEqual(guide.launch,stop.launch)
      assert(guide.story.cycle?.length,id)
    }
    assert.equal(guide.story.name,stop.name)
    assert(guide.story.paths.length===8&&guide.story.paths.every(r=>slopes.has(r)),id)
    assert(guide.story.lifts.length===3&&guide.story.lifts.every(r=>lifts.has('L'+r)),id)
    assert(slopes.has(guide.pair[0])&&lifts.has('L'+guide.pair[1]),id)
    for(const [key,start,end] of guide.story.cycle??[]){
      assert((slopes.has(key)||lifts.has(key))&&start>=0&&end>start&&end<=1,id+' '+key)
    }
    const link=(column,view)=>{
      const url=new URL(row[column])
      assert.equal(url.origin+url.pathname,'https://www.iskiing.me/')
      const q=url.searchParams
      assert.equal(q.get('view'),view)
      assert.equal(q.get('resort'),id)
      assert.equal(q.get('paused'),'0')
      return q
    }
    const ride=link('自动跟滑','play')
    assert.equal(ride.get('auto'),'1')
    assert.equal(ride.get('plan'),stop.plan)
    const legs=ride.get('plan').split(',').map(part=>{
      const [key,from,to]=part.split('~')
      const start=Number(from),end=Number(to)
      assert((slopes.has(key)||lifts.has(key))&&start>=0&&start<end&&end<=100000,id+' '+part)
      return key
    })
    assert.equal(ride.get('route'),legs[0])
    assert(slopes.has(legs[0])&&slopes.has(legs.at(-1))&&legs.some(key=>lifts.has(key)),id)
    const carve=link('单板刻滑','play')
    assert.equal(carve.get('auto'),'1')
    assert.equal(carve.get('gear'),'board')
    assert(slopes.has(carve.get('route')),id)
    assert.deepEqual([carve.get('route'),Number(carve.get('at'))],stop.launch)
    for(const [column,view] of Object.entries({自动环游:'loop',展播:'show',雪道图:'plan',场内地图:'mountain',三维沙盘:'resort'}))link(column,view)
  }
})
