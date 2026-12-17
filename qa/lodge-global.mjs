/** Full offline inventory sweep. Optionally pass one or more resort IDs. */
import { readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { loadDirectory } from './lodge-fixture.mjs'
import { places } from '../src/lodge/places.ts'
import { Planner } from '../src/lodge/planner.ts'
import { maxLegs } from '../src/lodge/itinerary.ts'

const files = readdirSync('public/global/sites').filter(f => f.endsWith('.bin')).map(f => f.slice(0,-4))
const requested = process.argv.slice(2)
const ids = requested.length ? files.filter(id => requested.includes(id)) : files
assert(ids.length>0 && requested.every(id => ids.includes(id)))
const started = Date.now(), errors = []
const total = {areas:0,runs:0,lifts:0,exits:0,guided:0,free:0,trips:0}
for (const id of ids) {
  try {
    const {directory:d,field} = loadDirectory(id,true)
    const {net} = d
    assert.equal(id,d.id)
    assert(d.runs.length>0)
    assert.equal(d.runs.length,d.site.runs.size)
    assert.equal(d.lifts.length,d.site.lifts.size)
    total.runs+=d.runs.length
    total.lifts+=d.lifts.length
    for (const l of d.lines.values()) {
      assert([l.distance,l.drop,l.angle,l.remaining(.43),...l.point(.43)].every(Number.isFinite),l.label)
      assert(l.distance>0 && net.length(l.key)>0)
      for (const e of net.exits(l.key)) {
        assert(net.items.has(e.to))
        assert(e.at>0 && e.at<=1 && e.enter>=0 && e.enter<1)
        assert([e.turn,e.gap].every(Number.isFinite))
        assert(e.gap>=0 && e.gap<=200)
        total.exits++
      }
    }
    for (const p of places(d,field)) {
      if (p.position) assert(p.position.every(Number.isFinite) && p.geo?.every(Number.isFinite),p.id)
    }
    const planner = new Planner(d)
    planner.open()
    assert(planner.trip,'No starting route')
    total[planner.mode]++
    if (planner.mode==='free') assert(d.runs.every(l => net.rating(l.key)>4))
    for (const t of planner.options) {
      assert(t.legs.length && t.legs.length<=maxLegs)
      assert(t.distance>0 && [t.distance,t.uphill,t.drop,t.transfer].every(Number.isFinite))
      if (planner.mode==='guided') assert(t.difficulty<=planner.request.limit)
      const encoded = net.encode(t.legs)
      assert.equal(net.encode(net.decode(encoded)),encoded)
      total.trips++
    }
    total.areas++
    field.geometry.dispose()
  } catch (err) {
    errors.push({id,message:err.message,at:err.stack.split('\n').find(x => x.includes('lodge-global.mjs'))})
  }
  if ((errors.length+total.areas)%500===0) console.log(total.areas+' ready, '+errors.length+' errors, '+(Date.now()-started)+' ms')
}
console.log(total,'elapsed '+(Date.now()-started)+' ms')
if (errors.length) console.error(errors.slice(0,12))
assert.equal(errors.length,0)
