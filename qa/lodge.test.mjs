import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadDirectory } from './lodge-fixture.mjs'
import { describe, maxLegs, recommend } from '../src/lodge/itinerary.ts'
import { createNetwork } from '../src/lodge/network.ts'
import { featuredPlaces, findPlaces, places, sources } from '../src/lodge/places.ts'
import { buildings, townGeometry } from '../src/lodge/settlement.ts'
import { Planner } from '../src/lodge/planner.ts'
import { Way } from '../src/scene/field.ts'
import { Carrier } from '../src/scene/motion.ts'
import { Traffic } from '../src/scene/traffic.ts'
import { Session } from '../src/ride/session.ts'
import { Guide } from '../src/ride/guide.ts'

const boards = new Map()
function site(id, coarse = false) {
  const key = id+'/'+coarse
  if (!boards.has(key)) boards.set(key,loadDirectory(id,coarse))
  return boards.get(key)
}

function connected(net, legs) {
  assert(legs.length)
  for (const [i,part] of legs.entries()) {
    assert(net.items.has(part.key))
    assert(part.start >= 0 && part.start < part.end && part.end <= 1)
    if (i) {
      const prev = legs[i-1]
      assert(net.exits(prev.key).some(e => e.to===part.key && e.enter===part.start && e.at===prev.end))
    }
  }
  const encoded = net.encode(legs)
  assert.equal(net.encode(net.decode(encoded)),encoded)
}

test('a grade-separated crossing is not a fork, an at-grade intersection is',() => {
  const run = (id,points) => ({id,name:id,level:'easy',points})
  const a = run('main',[[0,100,0],[180,40,0]])
  const flyover = run('high',[[90,145,-90],[90,101,90]])
  const fork = run('right',[[90,100,-90],[90,40,90]])
  const high = createNetwork({routes:[a,flyover],lifts:[]})
  assert.equal(high.exits('main').length,0)
  const graph = createNetwork({routes:[a,fork],lifts:[]})
  const [turn] = graph.exits('main')
  assert.equal(turn.to,'right')
  assert.equal(turn.at,.5)
  assert.equal(turn.enter,.5)
  assert(Math.abs(turn.turn-Math.PI/2) < 1e-6)
  assert(graph.exits('right')[0].turn<0)
})

test('only terminal stations can connect a lift and a run',() => {
  const main = {id:'A',name:'A',level:'easy',points:[[0,100,0],[800,0,0]]}
  const rope = {id:'B',name:'B',loop:[[400,0,-200],[400,55,0],[400,105,200]],upSamples:3}
  const graph = createNetwork({routes:[main],lifts:[rope]})
  assert.equal(graph.exits('A').length,0)
  assert.equal(graph.exits('LB').length,0)
})

test('the flagship follows the short stop clock and accepts a mid-run start',() => {
  const atlas = JSON.parse(readFileSync('public/resorts/yunding/atlas.json','utf8'))
  const net = createNetwork(atlas)
  assert.equal(createNetwork(atlas),net)
  assert(net.length('3A') < atlas.routes.find(r => r.id === '3A').modelLength-20)
  const [plan] = recommend(net,{limit:1,start:'5A',at:.37,end:'3A'})
  assert.deepEqual(plan.legs.map(l => l.key),['5A','3A'])
  assert.equal(plan.legs[0].start,.37)
  assert(plan.distance > 1150 && plan.distance < 1350)
  connected(net,plan.legs)
})

test('the two real inter-resort links are one-way, continuous and shareable across devices',() => {
  const desktop = site('chongli').directory
  const touch = site('chongli',true).directory
  assert.deepEqual([desktop.runs.length,desktop.lifts.length],[75,16])
  for (const [from,to] of [[desktop,touch],[touch,desktop]]) {
    for (const [via,target] of [['YW','01-2'],['WY','6A']]) {
      const links = from.net.exits(via)
      assert(links.length>0)
      assert(links.every(e => e.to===target && e.at>.99 && e.gap<3))
      const routes = recommend(from.net,{limit:2,through:via})
      assert(routes.length >= 2)
      for (const route of routes) {
        assert(route.difficulty<=2 && route.runs>=2)
        assert(route.legs.some(l => l.key===via))
        connected(from.net,route.legs)
        const copy = to.net.decode(from.net.encode(route.legs))
        assert.equal(copy.length,route.legs.length)
        connected(to.net,copy)
      }
    }
    for (const [key,item] of from.net.items) {
      for (const e of from.net.exits(key)) {
        if (from.net.items.get(e.to).area!==item.area) assert(['YW','WY'].includes(key))
      }
    }
  }
})

test('difficulty, selected start, requested finish and via are simultaneous constraints',() => {
  const dir = site('chongli').directory
  const net = dir.net
  const plans = recommend(net,{limit:2,start:'01-2',at:.25,through:'WY',end:'3A'})
  assert(plans.length>=1)
  for (const p of plans) {
    assert.equal(p.legs[0].start,.25)
    assert.equal(p.legs.at(-1).key,'3A')
    assert(p.legs.some(l => l.key==='WY'))
    connected(net,p.legs)
  }
  assert.deepEqual(recommend(net,{limit:1,through:'WY'}),[])
  assert.deepEqual(recommend(net,{limit:1,start:'07'}),[])
  assert.deepEqual(recommend(net,{limit:3,start:'20'}),[]) // unknown grade, free riding only
  const [loop] = recommend(net,{limit:2,start:'01-2',at:.9,through:'WY'})
  assert.equal(loop.legs[0].start,.9)
  assert.equal(loop.legs[0].end,1)
  assert(loop.lifts>=1)
  assert(loop.legs.filter(l => l.key === '01-2').length===2)
  connected(net,loop.legs)
})

test('custom itinerary supports easy continuation, alpine lift, undo and restart',() => {
  const dir = site('chongli').directory
  const planner = new Planner(dir)
  planner.open(dir.lines.get('5A'),.15)
  planner.change('plan-mode','custom')
  for (const target of ['3A','LY1']) {
    const last = planner.trip.legs.at(-1)
    const edges = dir.net.exits(last.key).filter(e => dir.net.rating(e.to)<=planner.request.limit)
    const index = edges.findIndex(e => e.to===target)
    assert(index>=0)
    planner.change('add',String(index))
    assert.equal(planner.trip.legs.at(-1).key,target)
    connected(dir.net,planner.trip.legs)
  }
  const up = planner.trip
  assert.equal(up.lifts,1)
  assert(up.uphill>1800 && up.transfer>70)
  planner.change('remove','')
  assert.equal(planner.trip.lifts,0)
  assert.equal(planner.trip.distance,up.distance)
  const saved = dir.net.encode(planner.trip.legs)
  planner.change('limit','3')
  assert.equal(dir.net.encode(planner.trip.legs),saved)
  planner.change('limit','1')
  assert.equal(dir.net.encode(planner.trip.legs),saved)
  planner.change('plan-mode','free')
  assert.equal(planner.trip.legs.length,1)
})

test('bad identifiers, discontinuities, invalid clocks and oversized shared routes fail closed',() => {
  const net = site('chongli').directory.net
  for (const bad of ['','x~0~1','6A~10~9','01~0~100001','6A~NaN~1','6A~0~100000,07~0~100000',
    '6A~0~100000,5A~5000~100000','6A~-1~100','%~0~1','6A~.1~1000','6A~0~100000~~','0'.repeat(4097)]) {
    assert.deepEqual(net.decode(bad),[])
  }
})

test('local POIs keep verified map anchors and allow a named record without a coordinate',() => {
  const {directory:dir,field} = site('chongli')
  const all = places(dir,field)
  assert(all.length >= 24)
  const [tea] = findPlaces(all,'cafe','万岚','wanlong')
  assert(tea && !tea.position && !tea.geo && tea.refs.length)
  const [summit] = findPlaces(all,'food','金花阁','genting')
  assert(summit.osm && summit.position && summit.geo)
  const [lng,lat] = dir.geographic(summit.position)
  assert(Math.abs(lng-115.406260) < 1e-5 && Math.abs(lat-40.951874) < 1e-5)
  assert.equal(findPlaces(all,'food','金花阁','wanlong').length,0)
  for (const p of all) assert(p.osm || p.refs.length)
})

test('a single resort cannot silently cross to the other side',() => {
  for (const [id,link] of [['wanlong','WY'],['genting','YW']]) {
    const {directory:dir,field} = site(id)
    assert(places(dir,field).every(p => p.side===id))
    assert.equal(dir.net.exits(link).length,0)
    const [trip] = recommend(dir.net,{limit:2})
    assert(trip.runs>1)
    connected(dir.net,trip.legs)
  }
})

test('large international areas respect their own network and filters',() => {
  const {directory:dir,field} = site('dolomiti',true)
  assert(dir.runs.length>1000)
  assert(places(dir,field).every(p => p.refs.includes('ski')))
  const [trip] = recommend(dir.net,{limit:2})
  assert(trip.runs>1 && trip.difficulty<=2)
  connected(dir.net,trip.legs)
  assert.equal(describe(dir.net,trip.legs).distance,trip.distance)
})

test('the profile distance follows the clipped 3D track, including partial lift rides',() => {
  const dir = site('chongli').directory
  for (const [key,line] of dir.lines) {
    for (const start of [0,.15356,.42,.985,1]) {
      const leg = describe(dir.net,[{key,start,end:1}])
      const remaining = line.remaining(start)
      assert(Math.abs(remaining-leg.distance-leg.uphill)<.001,key+' has a mismatched profile')
    }
  }
})

test('by default either cross-resort direction is offered to intermediate and advanced skiers',() => {
  const net = site('chongli').directory.net
  for (const limit of [2,3,4]) {
    const trips = recommend(net,{limit})
    assert(trips.length <= 3)
    for (const through of ['YW','WY']) assert(trips.some(p => p.legs.some(l => l.key===through)))
  }
})

test('map targets allow only eligible candidates and keep both endpoint choices after sharing',() => {
  const dir = site('chongli').directory
  const planner = new Planner(dir)
  planner.open(undefined,0,'WY')
  planner.target = 'from'
  assert(planner.candidates.some(l => l.key==='LY1'))
  assert(!planner.candidates.some(l => l.key==='07'))
  planner.choose(dir.lines.get('01-2'),.36)
  planner.target = 'to'
  assert(planner.candidates.every(l => l.level!=='lift'))
  planner.choose(dir.lines.get('3A'),.4)
  assert.equal(planner.request.end,'3A')
  assert.equal(planner.request.until,.4)
  assert.equal(planner.trip.legs.at(-1).end,.4)
  assert(Math.abs(planner.trip.pieces.at(-1).length-
    (dir.lines.get('3A').spatial.length-dir.lines.get('3A').remaining(.4)))<.02)
  assert.equal(planner.request.at,.36)
  const code = dir.net.encode(planner.trip.legs)
  const link = new URLSearchParams({plan:code,to:'3A',until:'.4',limit:'2',mode:'guided',auto:'1'})
  const clone = new Planner(dir)
  clone.open(dir.lines.get('01-2'),.36,'WY',link)
  assert.equal(clone.auto,true)
  assert.deepEqual(clone.request,planner.request)
  assert.equal(dir.net.encode(clone.trip.legs),code)
  link.set('plan','07~0~100000')
  clone.open(dir.lines.get('01-2'),.36,'WY',link)
  assert(!clone.trip.legs.some(l => l.key==='07'))
  clone.change('until','100')
  assert.equal(clone.trip.legs.at(-1).end,1)
  assert(clone.trip.distance>planner.trip.distance)
  clone.change('until','25')
  clone.change('to','5A')
  assert.equal(clone.request.until,undefined)
})

test('a finish behind the skier requires a real lift and a return to that run',() => {
  const dir = site('chongli').directory
  const [trip] = recommend(dir.net,{start:'01-2',at:.9,end:'01-2',until:.18,limit:2})
  assert.equal(trip.legs[0].start,.9)
  assert.equal(trip.legs.at(-1).end,.18)
  assert(trip.lifts>=1)
  assert.equal(trip.legs.at(-1).key,'01-2')
  connected(dir.net,trip.legs)
})

test('indoor courses keep the public elevation separate from the simulated pitch',() => {
  const {directory:dir} = site('qianhai')
  assert(dir.indoor)
  assert.equal(dir.site.area.drop,0)
  assert(dir.drop>25)
  assert(dir.runs.every(line => line.indoor && line.angle>0 && line.item.top===line.item.bottom))
  assert.equal(dir.lifts.length,0)
})

test('building rings retain OSM attribution and create finite, aligned facade meshes',() => {
  const data = JSON.parse(readFileSync('public/lodge/chongli.json','utf8'))
  assert.equal(data.type,'FeatureCollection')
  assert(data.attribution.includes('OpenStreetMap') && data.license.includes('odbl'))
  const ids = new Set()
  for (const f of data.features) {
    assert(/^way\/\d+$/.test(f.id))
    assert(!ids.has(f.id))
    ids.add(f.id)
    const outer = f.geometry.coordinates[0]
    assert(outer.length>=4 && outer.length<250)
    assert.deepEqual(outer[0],outer.at(-1))
  }
  let combined = 0
  for (const key of ['wanlong','genting','chongli']) {
    const {directory:dir,field} = site(key,true)
    const points = places(dir,field)
    const list = buildings(dir,field,data.features,points)
    if (key==='chongli') assert.equal(list.length,combined)
    else combined += list.length
    assert(list.length>10)
    for (const b of list) {
      assert(b.eaves>b.base && b.roof.peak>=b.eaves)
      assert(b.roof.width>5 && b.roof.width<320)
      assert(b.roof.center.every(Number.isFinite))
      assert(b.bounds[2]>b.bounds[0] && b.bounds[3]>b.bounds[1])
    }
    for (const p of points) if (p.roof) assert(p.roof.peak>p.position[1],p.id)
    if (key!=='wanlong') assert(points.find(p => p.id==='jinhua').roof)
    if (key!=='genting') assert(points.find(p => p.id==='twin').roof)
    const meshes = townGeometry(list)
    for (const g of meshes) {
      for (const name of Object.keys(g.attributes)) {
        const data = g.attributes[name]
        assert(data.array.every(Number.isFinite))
        assert.equal(data.count,g.attributes.position.count)
      }
      g.dispose()
    }
    if (key==='chongli') console.log(list.length+' building footprints, '+points.filter(p => p.roof).length+' building viewpoints')
  }
})

test('the 13 guide chunks resolve their own lift anchors and explicit sources',async () => {
  const stops = ['hemu','beidahu','niseko','zermatt','trois-vallees','dolomiti','are','whistler',
    'vail','valle-nevado','cardrona','perisher','afriski']
  let total = 0, pinned = 0
  for (const id of stops) {
    const {default:guide} = await import('../src/lodge/stops/'+id+'.ts')
    const {directory:dir,field} = site(id,true)
    const featured = featuredPlaces(dir,field,guide)
    assert(featured.length>=3,id+' needs three featured places')
    assert(featured.some(p => p.kind==='food'||p.kind==='cafe'))
    assert(featured.some(p => p.position))
    const unique = new Set(places(dir,field).map(p => p.id))
    for (const [i,p] of featured.entries()) {
      const title = id+' '+p.title
      total++
      assert(!unique.has(p.id),title)
      unique.add(p.id)
      assert(p.refs.length,title+' has no source')
      for (const key of [...p.refs,...guide.refs]) {
        const [label,href] = typeof key==='string' ? sources[key] : key
        assert(label && new URL(href).protocol==='https:',title)
      }
      if (guide.items[i].terminal) {
        pinned++
        assert(p.position && p.geo && p.reference,title+' missing position')
        const line = dir.lines.get(p.route)
        assert.equal(line.level,'lift')
        const route = line.point(p.progress)
        assert(Math.abs(route[0]-p.position[0])<.01 && Math.abs(route[2]-p.position[2])<.01,title)
        assert(p.geo.every(Number.isFinite))
      } else assert(p.query && !p.position && !p.geo,title+' needs a text-only search')
      assert(findPlaces(featured,'all',p.title).includes(p),title)
    }
  }
  console.log(total+' curated places in 13 stops, '+pinned+' station references')
})

test('every Chongli exit can be chosen at its actual position in free mode and in a plan',() => {
  const net = site('chongli').directory.net
  let count = 0
  for (const key of net.items.keys()) {
    for (const edge of net.exits(key)) {
      const {at,enter,to} = edge
      const start = Math.max(0,at-.03)
      for (const planned of [false,true]) {
        const legs = [{key,start,end:at},{key:to,start:enter,end:1}]
        const guide = new Guide(net,planned ? net.decode(net.encode(legs)) : [])
        guide.open(key,start)
        if (!planned) guide.choose(edge)
        assert.equal(guide.advance(at-.0001,false),undefined)
        const exit = guide.advance(at,false).next
        assert.equal(exit,edge)
        guide.depart(exit)
        assert.equal(guide.key,to)
        assert.equal(guide.position,enter)
      }
      count++
    }
  }
  assert(count>180)
  console.log(count+' independent downhill and station exits, in both modes')
})

test('all reachable Chongli endpoint pairs survive sharing and the actual ride guide',() => {
  const {net,runs} = site('chongli').directory
  const target = site('chongli',true).directory.net
  let attempts = 0, reachable = 0
  // Independent breadth-first walk over directed exits, with no scoring.
  for (const start of net.items.keys()) {
    if (net.rating(start)>4) continue
    const queue = [{key:start,enter:0,depth:1}]
    const seen = new Set(), keys = new Set([start])
    for (const {key,enter,depth} of queue) {
      if (depth===maxLegs) continue
      for (const e of net.exits(key)) {
        if (seen.has(e) || net.rating(e.to)>4 || (e.at-enter)*net.length(key)<=2) continue
        seen.add(e)
        keys.add(e.to)
        queue.push({key:e.to,enter:e.enter,depth:depth+1})
      }
    }
    for (const {key:end} of runs) {
      if (net.rating(end)>4) continue
      attempts++
      const [trip] = recommend(net,{start,end,limit:4})
      assert.equal(!!trip,keys.has(end),start+' to '+end)
      if (!trip) continue
      reachable++
      const copy = target.decode(net.encode(trip.legs))
      assert.equal(copy.length,trip.legs.length)
      assert(copy.length<=maxLegs)
      const guide = new Guide(target,copy)
      guide.open(start,0)
      for (const [i,leg] of copy.entries()) {
        assert.equal(guide.key,leg.key)
        assert.equal(guide.position,leg.start)
        const departure = guide.advance(leg.end,true)
        if (i===copy.length-1) assert(departure.finish)
        else guide.depart(departure.next)
      }
      assert.equal(guide.key,end)
    }
  }
  console.log(reachable+' reachable end-to-end routes out of '+attempts+' graded endpoint pairs')
  assert(reachable>6200)
})

test('both directions, multiple lifts and a return loop complete in the 90 Hz integrator',() => {
  const {directory:dir,field} = site('chongli',true)
  const {net,atlas} = dir
  for (const [through,from,to,at,until] of [
    ['WY'],['YW'],['WY','01','8C'],['YW','8C','15'],['WY','01-2',undefined,.9],
    ['WY','01-2','3A',.55,'38'],
  ]) {
    const planner = new Planner(dir)
    planner.open(dir.lines.get(from),at,through)
    if (to) planner.change('to',to)
    if (until) planner.change('until',until)
    const trip = planner.trip
    if (to && !until) {
      assert(trip.lifts>=2)
      assert.equal(trip.legs.at(-1).key,to)
      assert(trip.pieces.some(p => p.gap>145 && p.gap<=200))
    }
    const plan = net.decode(net.encode(trip.legs))
    // Use real carriers and motion with other guests disabled in a CPU test.
    const carriers = trip.pieces.filter(p => 'loop' in p.item)
      .map(p => new Carrier(p.item,new Way(p.item.loop,true),0))
    const traffic = {frameTime:0,riders:[],carriers,guests:carriers.slice(),
      follow:Traffic.prototype.follow,seek:Traffic.prototype.seek,advance:Traffic.prototype.advance}
    const route = plan[0].key, seen = [route], records = []
    let finishes = 0
    const session = new Session({atlas,field},net,traffic,{
      resort:dir.id,mode:'play',route,at:plan[0].start,plan,
      gear:through==='WY'?'board':'skis',suit:'#f46332',chair:false,cruise:true,
    },{cue(){},open(){seen.push(session.guide.key)},record(r){records.push(r)},finish(){finishes++}})
    const controls = {turn:0,push:0,brake:0}
    session.start()
    for (let i=0;i<90*2100 && !session.finished;i++) session.step(1/90,controls)
    assert(session.finished,'stopped at '+session.guide.key+' '+session.guide.position)
    assert.equal(finishes,1)
    assert.deepEqual(seen,plan.map(leg => leg.key))
    if (until) {
      assert(Math.abs(session.guide.position-Number(until)/100)<.002)
      assert.equal(records.at(-1).complete,false)
    }
    assert(records.some(r => r.route===through))
    assert.equal(records.filter(r => r.lifts).length,trip.lifts)
    console.log(through+' '+Math.round(trip.distance)+' m '+seen.join(' → '))
  }
})
