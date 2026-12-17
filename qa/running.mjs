/** Exercise each moving line in the same mobile geometry used by the live scene.
 * A generated site, a working carrier, and a linked itinerary are different claims. */
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
import { areas, catalog, load } from './global-harness.mjs'
import { Way } from '../src/scene/field.ts'
import { Rider, Carrier, riderCount } from '../src/scene/motion.ts'
import { Directory } from '../src/lodge/domain.ts'
import { Planner } from '../src/lodge/planner.ts'

const started = performance.now()
const ids = process.argv.slice(2)
const chosen = ids.length ? ids.map(id => areas.find(a => a.id === id)) : areas
const results = [], errors = []
function moves(guest, key) {
  const from = guest.pos.clone(), phase = guest.progress
  for (const dt of [.055, .297, .71]) {
    guest.advance(dt)
    assert(Number.isFinite(guest.pos.lengthSq() + guest.progress + guest.speed), key)
  }
  assert(guest.pos.distanceTo(from) > .00001 && guest.progress !== phase, 'No motion on ' + key)
}
for (const area of chosen) {
  const { id } = area
  let ctx
  try {
    ctx = load(area, true)
    const { board, field, resort } = ctx
    const { atlas, runs, lifts, site } = board
    let riders=0, carriers=0, aerial=0
    for (const run of runs) {
      const path = new Way(run.points), n = riderCount(run, path)
      assert(Number.isInteger(n) && n > 0)
      moves(new Rider(run, path, 0, n, field, atlas), run.id)
      riders+=n
    }
    for (const lift of lifts) {
      assert(Number.isInteger(lift.count) && lift.count >= 2)
      moves(new Carrier(lift, new Way(lift.loop, true), 0), 'L' + lift.id)
      carriers+=lift.count
      if (!lift.surface) aerial++
    }
    assert.equal(runs.length, area.runs)
    assert.equal(lifts.length, area.lifts)
    const dir = new Directory(atlas, resort, site)
    const planner = new Planner(dir)
    planner.open()
    assert(planner.trip)
    const plans = planner.options.filter(t => planner.mode === 'guided' && t.legs.length > 1)
    const paired = plans.filter(t => t.legs.some((l,i) => i>0 && i<t.legs.length-1 && l.key.startsWith('L')))
    const featured = paired[0] ?? plans[0]
    const code = featured ? dir.net.encode(featured.legs) : ''
    if (code) assert.equal(dir.net.encode(dir.net.decode(code)), code)
    for (const shot of resort.show) if(shot.path) assert(dir.lines.has(shot.path))
    results.push({id,riders,carriers,aerial,hero:resort.hero,shots:resort.show.length,
      guided:planner.mode==='guided',linked:plans.length,paired:paired.length,code})
  } catch(e) {
    errors.push([id, e.message, e.stack.split('\n').slice(1,3)])
    if(errors.length<6) console.error(errors.at(-1))
  } finally { ctx?.field.geometry.dispose() }
  const n=results.length+errors.length
  if(n%500===0) console.log(n,'checked',errors.length,'failed',((performance.now()-started)/1000).toFixed(1)+'s')
}
if (process.env.RUNNING_REPORT) writeFileSync(process.env.RUNNING_REPORT,JSON.stringify({date:catalog.date,results,errors}))
assert.equal(errors.length,0,JSON.stringify(errors.slice(0,3)))
for (const country of ['global','CN','chongli']) {
  const codes=new Set(chosen.filter(a=>country==='chongli'?a.id==='chongli':a.id!=='chongli'&&(country==='global'||a.code===country)).map(a=>a.id))
  const matches=results.filter(a=>codes.has(a.id))
  console.log(country, matches.length, Object.fromEntries(['riders','carriers','aerial','guided','linked','paired'].map(k=>[k,matches.filter(a=>a[k]).length])))
}
if(ids.length)console.table(results)
