import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { areas, catalog, read, load, verifyBoard, verifyGrid } from './global-harness.mjs'
import { findArea, decodePreview, unpack, validAreaId } from '../src/global/catalog.ts'

test('global catalogue and source audit describe one deduplicated snapshot', async () => {
  const meta = JSON.parse(read('sources.json'))
  assert.equal(catalog.date,meta.date)
  assert.equal(catalog.v,1)
  assert.deepEqual(await unpack(new Uint8Array(read('catalog.bin'))),JSON.parse(read('catalog.json')))
  const count=meta.included
  assert.equal(catalog.runs,count.runs)
  assert.equal(catalog.lifts,count.lifts)
  assert.equal(catalog.areas.length,count.areas)
  assert.equal(catalog.countries,new Set(catalog.areas.map(a=>a.code)).size)
  assert.equal(catalog.areas.reduce((n,a)=>n+a.runs,0),count.runAssignments)
  assert.equal(catalog.areas.reduce((n,a)=>n+a.lifts,0),count.liftAssignments)
  assert.ok(catalog.areas.length>4000&&catalog.runs>90000&&catalog.countries>60)
  assert.equal(new Set(areas.map(a=>a.id)).size,areas.length)
  for(const a of areas){
    assert.ok(validAreaId(a.id)&&Math.abs(a.lat)<90&&Math.abs(a.lon)<=180)
    assert.ok(a.runs>0&&a.name&&a.code)
  }
  for (const id of ['../','x/y','x?','', 'foo..', 'bad #','x'.repeat(128)])assert.ok(!validAreaId(id))
  for (const bad of [[0],[1,255],[1,2,3,4]])assert.throws(()=>decodePreview(new Uint8Array(bad)))
})

test('combined Chongli ski area preserves two sets of runs and the two interchanges', () => {
  const combined = load(catalog.featured)
  verifyBoard(combined)
  const {site,runs,lifts}=combined.board
  const physical=new Set(['wanlong','genting'])
  assert.ok(site.runs.has('8C')&&site.runs.has('07')&&site.lifts.has('Y1')&&site.lifts.has('W1'))
  assert.ok(site.runs.has('WY')&&site.runs.has('YW'))
  for(const run of runs)assert.ok(physical.has(run.area))
  for(const lift of lifts)assert.ok(physical.has(lift.area))
  for(const id of physical){
    const own=load(findArea(catalog,id))
    verifyBoard(own,false)
    assert.equal(own.board.runs.length,runs.filter(r=>r.area===id).length)
    assert.equal(own.board.lifts.length,lifts.filter(r=>r.area===id).length)
    // A single OSM way can split into several independently named segments.
    const remaining=[...site.runs.values()].filter(r=>r.area===id)
    for(const run of own.board.site.runs.values()){
      const at=remaining.findIndex(row=>row.refs.join()===run.refs.join()&&Math.abs(row.ground-run.ground)<1.5)
      assert.ok(at>=0)
      remaining.splice(at,1)
    }
    assert.equal(remaining.length,0)
  }
  const summary=verifyGrid(combined.field)
  assert.ok(summary.triangles<200000)
})

test('small, indoor and large areas have traversable terrain on a mobile budget', () => {
  const smallest=areas.reduce((a,b)=>a.longest<b.longest?a:b)
  for(const id of [smallest.id,'qianhai','niseko','afriski','dolomiti']){
    const ctx=load(findArea(catalog,id))
    verifyBoard(ctx,false)
    const stats=verifyGrid(ctx.field)
    assert.ok(stats.vertices<115000)
    assert.ok(Number.isFinite(stats.maxGradient))
  }
})
