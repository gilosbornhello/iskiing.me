import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { itemKey } from '../src/data/resorts.ts'
import { Way } from '../src/scene/field.ts'
import { Rider, Carrier } from '../src/scene/motion.ts'
import { compileAtlas, describe } from '../src/global/atlas.ts'
import { decodePreview, validAreaId } from '../src/global/catalog.ts'
import { Raster, Corridors, SkiField } from '../src/global/grid.ts'
import { readSlopes, readRopes } from '../src/global/payload.ts'
import { getGlobal } from '../src/global/site.ts'

export const read = key => readFileSync(new URL('../public/global/' + key, import.meta.url))
export const catalog = JSON.parse(gunzipSync(read('catalog.bin')))
export const areas = [catalog.featured, ...catalog.areas]
export const supplementary = JSON.parse(read('../lodge/nz.json')).areas
export const exhibitAreas = [...areas,...supplementary]
export const siteData = id => JSON.parse(gunzipSync(read(id.startsWith('nz-')?'../resorts/'+id+'/site.bin':'sites/' + id + '.bin')))

export function load(area, mobile = true) {
  assert.ok(validAreaId(area.id))
  const data = siteData(area.id)
  assert.deepEqual(data.area, area)
  assert.equal(data.date, catalog.date)
  assert.equal(data.v, catalog.v)
  const slopes = readSlopes(data), ropes = readRopes(data)
  const sea = Math.min(0, area.low)
  const raster = new Raster(data.near,sea), backdrop = new Raster(data.far,sea)
  const lanes = new Corridors(raster,slopes,area.indoor)
  const field = new SkiField(raster,lanes,slopes,mobile)
  const board = compileAtlas(data,field,slopes,ropes,mobile)
  const resort = describe(data,board)
  return {area, data, raster, backdrop, lanes, slopes, ropes, field, board, resort}
}

export function verifyBoard(ctx, all = true) {
  const {area, raster, backdrop, field, board, resort} = ctx
  const site = getGlobal(board.atlas)
  assert.equal(site, board.site)
  assert.equal(site.area, ctx.data.area)
  assert.ok(backdrop.x>raster.x && backdrop.z>raster.z)
  assert.deepEqual(site.geo(0,0), [area.lon,area.lat])
  assert.equal(board.runs.length,area.runs)
  assert.equal(board.lifts.length,area.lifts)
  assert.equal(site.runs.size,area.runs)
  assert.equal(site.lifts.size,area.lifts)
  assert.equal(area.grades.reduce((n,c)=>n+c,0),area.runs)
  assert.ok(area.top-area.low===area.drop)
  assert.ok(board.runs.length)
  const keys = new Set([...board.runs,...board.lifts].map(itemKey))
  assert.equal(keys.size,area.runs+area.lifts)
  assert.ok(site.runs.has(resort.hero))
  assert.ok(!area.lifts||site.lifts.has(resort.lift))
  for (const s of resort.show) if(s.path)assert.ok(keys.has(s.path), area.id + '/' + s.path)
  for (const key of resort.highlights) assert.ok(keys.has(key))
  const preview = read(area.simulation?'../resorts/'+area.id+'/trace.bin':'traces/'+area.id+'.bin')
  assert.ok(preview.length>3&&preview.length<=700)
  const lines = decodePreview(preview)
  assert.ok(lines.some(l=>l.kind!=='lift'))
  for (const line of lines) {
    assert.ok(line.points.length>=2)
    for (const [x,z] of line.points) assert.ok(x>=0&&x<=320&&z>=0&&z<=180)
  }
  const finite = p => Number.isFinite(p.x+p.y+p.z)
  for (const run of board.runs) {
    assert.ok(/^[A-KM-Z0-9][0-9A-Z]+(-[0-9]+)?$/.test(run.id), run.id)
    assert.ok(!['AE','SS','SX','HP','MO','PGS','SBX'].includes(run.id))
    assert.ok(run.top>=run.bottom)
    assert.ok(run.length>0&&run.modelLength>0)
    assert.ok(run.points.length>1&&run.guestCount>0)
    if (!all && run.id!==resort.hero)continue
    const path = new Way(run.points)
    assert.ok(path.length>0)
    const r = new Rider(run,path,0,run.guestCount,field,board.atlas)
    for (const interval of [0,.055,1.56,r.distance/8]){
      r.advance(interval)
      assert.ok(finite(r.pos)&&finite(r.direction)&&finite(r.normal)&&Number.isFinite(r.progress+r.speed))
    }
    assert.ok(r.progress>=0&&r.progress<1)
  }
  for (const lift of board.lifts) {
    assert.ok(lift.loop.length>4&&lift.upSamples>1)
    assert.ok(lift.upEnd>0&&lift.upEnd<1)
    assert.ok(lift.count>=2&&lift.cabinSpeed>0)
    assert.ok(lift.drop>=0)
    assert.deepEqual(lift.loop[0],lift.loop.at(-1))
    if (!all && lift.id!==resort.lift)continue
    const way = new Way(lift.loop,true)
    const c = new Carrier(lift,way,0)
    for (const interval of [0,.055,10,way.length/lift.cabinSpeed]){
      c.advance(interval)
      assert.ok(finite(c.pos)&&finite(c.direction)&&Number.isFinite(c.progress+c.speed))
    }
  }
}

// Every triangle has positive area. Integrated plan area catches missing cells.
// Query a barycentric sample per face to exercise the quadtree lookup as rendered.
export function verifyGrid(field) {
  const p=field.geometry.getAttribute('position').array
  const tri=field.geometry.index.array
  const raster=field.dem
  let area=0,low=Infinity,high=-Infinity,maxGradient=0
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3
    const xb=p[b]-p[a],zb=p[b+2]-p[a+2],xc=p[c]-p[a],zc=p[c+2]-p[a+2]
    const double=zb*xc-xb*zc
    if(!(double>0))throw Error('Invalid face winding at '+i)
    area+=.5*double
    const h=p[a+1],hb=p[b+1]-h,hc=p[c+1]-h
    low=Math.min(low,h)
    high=Math.max(high,h)
    const gradient=Math.hypot(zb*hc-zc*hb,xc*hb-xb*hc)/double
    maxGradient=Math.max(maxGradient,gradient)
    const ref=(p[a+1]+p[b+1]+p[c+1])/3
    const actual=field.at((p[a]+p[b]+p[c])/3,(p[a+2]+p[b+2]+p[c+2])/3)
    if(!(Math.abs(actual-ref)<.002))throw Error('Field miss at '+i+' = '+actual+' / '+ref)
  }
  assert.ok(Math.abs(area-4*raster.x*raster.z)<.01,'Geometry coverage mismatch')
  return {vertices:p.length/3,triangles:tri.length/3,low,high,maxGradient}
}
