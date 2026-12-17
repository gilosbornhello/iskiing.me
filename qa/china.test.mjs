import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { exhibitAreas as areas, catalog, load, supplementary } from './global-harness.mjs'
import { useResort } from '../src/data/resorts.ts'
import { stories, circuits } from '../src/data/stories.ts'
import { modelIds, modelId, collections, originals, regionOf, galleryLink } from '../src/data/series.ts'
import { continent } from '../src/earth/geo.ts'
import { carveLink, nzKm } from '../src/data/featured.ts'
import { launches } from '../src/data/starts.generated.ts'
import { cuts } from '../src/data/cuts.generated.ts'
import { Way } from '../src/scene/field.ts'
import { Rider, riderCount } from '../src/scene/motion.ts'
import { exhibits, snapshot } from '../src/data/exhibits.generated.ts'
import { prepareExhibit } from '../src/global/exhibit.ts'
import { sheet, width, height } from '../src/scene/sheet.ts'
import { createNetwork } from '../src/lodge/network.ts'

const file=path=>new URL('../public/'+path,import.meta.url)
const json=path=>JSON.parse(readFileSync(file(path)))
const motion=json('lodge/motion.json')
const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]))
test('Carving launches and chapter offsets are local to the featured mountains',()=>{
  for(const id of [...Object.keys(launches),...Object.keys(cuts)])assert(modelIds.includes(id),id)
  for(const id of modelIds){
    const q=new URLSearchParams(carveLink(id))
    assert.equal(q.get('resort'),id)
    assert(stories[id].paths.includes(q.get('route')))
    assert.equal(q.get('skill'),'extreme')
    assert(Number(q.get('at'))>=0 && Number(q.get('at'))<1)
    const [run,at]=launches[id]??[stories[id].paths[0],0]
    assert.deepEqual([q.get('route'),Number(q.get('at'))],[run,at])
  }
})
test('Five regional collections count single areas once, separate simulated lines and exclude the combined board',()=>{
  assert.equal(snapshot,catalog.date)
  assert.equal(motion.date,snapshot)
  assert.equal(modelId('langshan'),'w1101207107')
  assert.equal(modelId('jikepulin'),'hemu')
  for(const obj of [stories,exhibits,circuits])assert.deepEqual(Object.keys(obj).sort(),[...modelIds].sort())
  assert.equal(new Set(modelIds).size,142)
  assert.deepEqual(Object.values(collections).map(rows=>rows.length), [51,30,10,20,30])
  for(const [zone,ids] of Object.entries(collections)){
    for(const id of ids){
      assert.equal(regionOf(id),zone)
      assert.equal(galleryLink(id),zone==='CN'?'?view=china':'?view=featured&zone='+zone)
      if(['CN','JP','NZ'].includes(zone))assert.equal(areas.find(a=>a.id===id).code,zone)
    }
    if(['JP','EU','NA'].includes(zone)){
      const region=zone==='EU'?'欧洲':'北美洲'
      const expected=catalog.areas.filter(a=>zone==='JP'?a.code==='JP':continent(a.code)===region)
        .sort((a,b)=>b.km-a.km).slice(0,ids.length)
      assert.deepEqual(ids,expected.map(a=>a.id))
      assert.deepEqual(ids.map(id=>exhibits[id].km),expected.map(a=>a.km))
    }
  }
  assert.equal(nzKm.length,24)
  assert.deepEqual(nzKm,[...nzKm].sort((a,b)=>b-a))
  assert.equal(supplementary.length,9)
  assert.equal(supplementary.filter(a=>a.simulation==='tow').length,3)
  assert.deepEqual(collections.NZ.slice(24),supplementary.filter(a=>a.simulation==='air').map(a=>a.id))
  for(const area of supplementary){
    assert.equal(exhibits[area.id].simulation,area.simulation)
    assert(!catalog.areas.some(a=>a.id===area.id))
    assert(!motion.rows[area.id])
  }
  assert.equal(originals.length,13)
  const total=k=>originals.reduce((n,id)=>n+exhibits[id][k],0)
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
  if(id==='dolomiti'||id==='amade')assert(model.sectors?.length>=5)
  if(model.sectors){
    const seen=new Set()
    assert(model.sectors.length>=2 && model.sectors.length<=10)
    for(const {title,center,length,yaw,landmarks} of model.sectors){
      const primary=landmarks[0]
      assert(title && primary.id.startsWith('L') && !seen.has(primary.id))
      seen.add(primary.id)
      assert(center.every(Number.isFinite) && Number.isFinite(yaw) && length>380)
      assert(landmarks.length<=6 && landmarks.every(m=>keys.has(m.id)))
    }
  }
  for(const chapter of model.show){
    if(chapter.path){
      assert(keys.has(chapter.path),id+' '+chapter.path)
      assert(chapter.at>=0&&chapter.at<1)
      if(!chapter.path.startsWith('L')){
        const run=atlas.routes.find(r=>r.id===chapter.path)
        const path=new Way(run.points)
        const count=riderCount(run,path)
        // The followed skier depends on how long the previous scene ran.
        // No possible phase should loop back to the summit during this cut.
        for(let i=0;i<count;i++){
          const rider=new Rider(run,path,i,count,field,atlas)
          rider.progress=Math.max(.0001,chapter.at)
          rider.pose()
          const y=rider.pos.y
          rider.advance(chapter.duration)
          assert.equal(rider.lap,0,id+' '+chapter.path+' wrapped during a shot')
          assert(y>rider.pos.y,id+' '+chapter.path+' ended above the starting point')
        }
      }
    }
    assert(chapter.duration>0)
  }
  const down=atlas.routes.find(r=>r.id===model.hero),up=atlas.lifts.find(l=>l.id===model.lift)
  const net=createNetwork(atlas),legs=net.decode(record.plan)
  assert(down&&up)
  if(!model.cycle){
    assert(!up.surface && down.length>800)
    assert(distance(up.loop[up.upSamples-1],down.points[0])<=155,id+' upper transfer')
    assert(distance(up.loop[0],down.points.at(-1))<=155,id+' lower transfer')
  }else{
    const round=net.encode(model.cycle.map(([key,start,end])=>({key,start,end})))
    const twice=round+','+round
    assert.equal(net.encode(net.decode(twice)),twice,id+' can repeat without an unconnected exit')
    assert.equal(!!up.flight,record.simulation==='air')
  }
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
