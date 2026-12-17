import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { areas, catalog, load } from './global-harness.mjs'
import { useResort } from '../src/data/resorts.ts'
import { china, circuits } from '../src/data/china.ts'
import { modelIds, modelId } from '../src/data/series.ts'
import { exhibits, snapshot } from '../src/data/exhibits.generated.ts'
import { prepareExhibit } from '../src/global/exhibit.ts'
import { sheet, width, height } from '../src/scene/sheet.ts'
import { createNetwork } from '../src/lodge/network.ts'

const file=path=>new URL('../public/'+path,import.meta.url)
const json=path=>JSON.parse(readFileSync(file(path)))
const motion=json('lodge/motion.json')
const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]))
test('China gallery counts single resorts, excludes the already covered combined board',()=>{
  assert.equal(snapshot,catalog.date)
  assert.equal(motion.date,snapshot)
  assert.equal(modelId('langshan'),'w1101207107')
  assert.equal(modelId('jikepulin'),'hemu')
  for(const obj of [china,exhibits,circuits])assert.deepEqual(Object.keys(obj).sort(),[...modelIds].sort())
  const unique=modelIds.filter(id=>id!==catalog.featured.id)
  assert.equal(unique.length,13)
  const total=k=>unique.reduce((n,id)=>n+exhibits[id][k],0)
  assert.deepEqual(['runs','lifts','aerial'].map(total),[501,128,83])
  const on=catalog.areas.filter(a=>motion.rows[a.id][1]>0)
  const local=on.filter(a=>a.code==='CN')
  assert.deepEqual([on.length,local.length,local.filter(a=>motion.rows[a.id][2]).length,local.filter(a=>motion.rows[a.id][5]).length],[4647,174,103,62])
})
for(const id of modelIds)test(id+' • independent map, local shots, short transfers and an automatic itinerary',async()=>{
  const area=areas.find(a=>a.id===id)
  const {board,resort,field}=load(area)
  const {atlas}=board
  const model=prepareExhibit(resort,atlas)
  useResort(model)
  const record=exhibits[id]
  const base='resorts/'+id+'/'
  const flat=json(base+'atlas.json')
  assert.equal(flat.exhibit.id,id)
  assert.equal(flat.exhibit.name,model.name)
  assert.deepEqual(flat.locator,atlas.locator)
  const keys=new Set()
  for(const [rows,prefix] of [['routes',''],['lifts','L']]){
    assert.deepEqual(flat[rows].map(r=>r.id),atlas[rows].map(r=>r.id))
    for(const item of flat[rows]){
      assert.match(item.id,/^[a-zA-Z0-9-]+$/)
      assert.doesNotMatch(item.name,/[<>&"']|对客开放/)
      assert.equal(item.name,atlas[rows].find(r=>r.id===item.id).name)
      keys.add(prefix+item.id)
    }
  }
  assert.equal(keys.size,record.runs+record.lifts)
  assert.equal(model.show.length,18)
  assert.equal(model.tour.length,8)
  for(const chapter of model.show){
    if(chapter.path){
      assert(keys.has(chapter.path),id+' '+chapter.path)
      assert(chapter.at>=0&&chapter.at<1)
    }
    assert(chapter.duration>0)
  }
  const down=atlas.routes.find(r=>r.id===model.hero),up=atlas.lifts.find(l=>l.id===model.lift)
  assert(!up.surface && down.length>800)
  assert(distance(up.loop[up.upSamples-1],down.points[0])<=155,id+' upper transfer')
  assert(distance(up.loop[0],down.points.at(-1))<=155,id+' lower transfer')
  const net=createNetwork(atlas),legs=net.decode(record.plan)
  assert.equal(net.encode(legs),record.plan)
  assert(!legs[0].key.startsWith('L')&&!legs.at(-1).key.startsWith('L')&&legs.some(l=>l.key.startsWith('L')))
  const {traces}=sheet(flat)
  assert.equal(traces.length,keys.size)
  for(const {length,path,key,pin} of traces){
    assert(keys.has(key),key)
    assert(Number.isFinite(length)&&length>0,key)
    assert(path.every(([x,y])=>x>=0&&x<=width&&y>=0&&y<=height),key+' is off sheet')
    assert(Number.isFinite(pin.x+pin.y),key)
  }
  const cover=await sharp(file(base+'cover.webp').pathname).metadata()
  assert.equal(cover.width,720)
  if(id!==catalog.featured.id){
    const thumb=await sharp(file(base+'thumb.webp').pathname).metadata()
    assert.equal(thumb.width,448)
  }
  field.geometry.dispose()
})
