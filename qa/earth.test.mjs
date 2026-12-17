
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Chart, LabelSpace, gridStep, topZoom } from '../src/earth/chart.ts'
import { bearing, continent, distance, facts, featured, home, journeyStops, plain, preset,
  project, searchKey, unproject, url, wrap } from '../src/earth/geo.ts'
import { accepts, box, categories, indexCatalog, matches, searchAreas } from '../src/earth/regions.ts'
import { totals } from '../src/earth/season.ts'
import { scenes, skills, start } from '../src/earth/trials.ts'
import { completed, favorites, history, installLog, isFavorite, toggleFavorite, writeLocal } from '../src/account.ts'

const catalog=JSON.parse(readFileSync('public/global/catalog.json'))
const index=indexCatalog(catalog)
const areas=[...index.values()]
const near=(x,y,tolerance=1e-7)=>assert(Math.abs(x-y)<tolerance,x+' vs '+y)

test('globe and journey refer to the exact catalog, without double-counting the combined area',()=>{
  for(const k of ['countries','date','runs','lifts'])assert.equal(facts[k],catalog[k])
  assert.equal(facts.total,catalog.areas.length)
  assert.equal(index.size,facts.total+1)
  assert.equal(home.id,'chongli')
  assert.equal(preset('yunding').id,'genting')
  assert.equal(new Set(featured.map(a=>a.id)).size,featured.length)
  for(const a of featured){
    const entry=index.get(a.id)
    for(const key of ['name','code','runs','lifts','km','drop','lat','lon'])assert.equal(a[key],entry[key],a.id+' '+key)
  }
  assert.equal(journeyStops.length,14)
  assert.equal(new Set(journeyStops.map(s=>s.id)).size,14)
  assert.equal(new Set(journeyStops.map(s=>continent(s.code))).size,6)
  for(const stop of facts.stops){
    assert(index.has(stop.id))
    assert(stop.length>0&&stop.name&&stop.route)
  }
})
test('orthographic forward and inverse stay aligned at both poles and across the date line',()=>{
  for(const lat of [-89,-48,0,42,89])for(const lon of [-180,-10,100,179.8]){
    const ctr={lat,lon}
    for(const a of featured){
      const p=project(ctr,a)
      near(p.x*p.x+p.y*p.y+p.z*p.z,1)
      if(p.z<1e-4)continue
      const q=unproject(ctr,p.x,p.y)
      near(q.lat,a.lat)
      near(wrap(q.lon-a.lon),0)
    }
    assert.equal(unproject(ctr,2,0),undefined)
  }
  const a={lat:0,lon:179.5},b={lat:0,lon:-179.5}
  near(distance(a,b),111.195,0.002)
  assert.equal(bearing(a,b),'东')
  assert.equal(bearing(b,a),'西')
  assert.equal(box([a,b]).width,1)
  assert.equal(box([a,b]).lon,-180)
  assert.equal(distance(home,home),0)
})
test('map fits nearby resorts and preserves the touch anchor on zoom',()=>{
  const chart=new Chart()
  chart.width=374;chart.height=332
  const stops=['wanlong','genting','thaiwoo'].map(id=>index.get(id))
  chart.fit(stops)
  for(const site of stops){
    const v=chart.xy(site)
    assert(chart.contains(v))
    const back=chart.geo(v)
    near(back.lat,site.lat)
    near(back.lon,site.lon)
  }
  const p={x:277,y:135},a=chart.geo(p)
  chart.pin(a,p,chart.center.zoom*2)
  near(chart.xy(a).x,p.x,.01)
  near(chart.xy(a).y,p.y,.01)
  chart.update({zoom:1e6,lat:0,lon:361})
  assert.equal(chart.center.zoom,topZoom)
  near(chart.center.lon,1)
  assert.equal(gridStep(345),500)
  const space=new LabelSpace()
  space.hold([10,10,25,30])
  assert(!space.free([33,35,16,12]))
  assert(space.free([78,17,10,10]))
  space.reset()
  assert(space.free([11,11,8,8]))
})
test('search handles names, variants, compound queries, multilingual names and grades',()=>{
  assert.equal(searchKey('École d’Huez'),'ecoledhuez')
  for(const [k,id] of [['二世谷','niseko'],['北海道 二世古','niseko'],['Valle Nevado','valle-nevado'],
    ['北大壶','beidahu'],['万龙滑雪场','wanlong'],['太舞','thaiwoo'],['惠斯勒','whistler']]){
    assert.equal(searchAreas(areas,k)[0]?.id,id,k)
  }
  for(const [i,predicate] of [a=>a.grades[0]>0,a=>a.grades[1]>0,a=>a.grades[2]>0,
    a=>a.lit>0,a=>a.indoor,a=>a.lifts>0].entries()){
    assert.deepEqual(areas.filter(a=>accepts(a,i+1)),areas.filter(predicate))
  }
  const groups=categories(catalog.areas,0)
  assert.equal(groups.length,facts.countries)
  assert.equal(groups.reduce((s,v)=>s+v.count,0),facts.total)
  for(const group of groups)for(const region of categories(group.areas,1)){
    assert(region.areas.every(a=>matches(a,[group.key,region.key])))
  }
})
test('every curated launch preserves the advertised equipment, route and viewpoint',()=>{
  assert.equal(scenes.length,12)
  assert.equal(skills.length,6)
  for(const t of [...scenes,...skills]){
    assert(t.resort==='yunding'||index.has(t.resort))
    const p=new URLSearchParams(start(t))
    for(const k of ['resort','gear','time','camera','at','route'])assert.equal(p.get(k),String(t[k]))
    assert.equal(p.get('view'),'play')
    assert.equal(p.get('paused'),'0')
    assert.equal(p.get('auto'),'1')
    if(t.skill)assert.equal(p.get('skill'),t.skill)
  }
  const q=new URLSearchParams(url('map','chongli',{q:'a"<>/ &?哈',hidden:false,zero:0}))
  assert.equal(q.get('q'),'a"<>/ &?哈')
  assert.equal(q.get('zero'),'0')
  assert(!q.has('hidden'))
  assert.equal(plain('<b>"R&D"</b>'),'&lt;b&gt;&quot;R&amp;D&quot;&lt;/b&gt;')
})
function trip(resort,other={}){
  return {id:'t1',at:'2026-12-16T10:15:22Z',gear:'skis',mode:'play',route:'1A',resort,distance:1000,
    drop:115,lifts:0,tricks:1,score:60,combo:0,duration:90,maxSpeed:42,falls:0,gates:0,medal:'none',complete:true,...other}
}
test('passport awards full runs only, counts lifts separately and keeps the best slalom',()=>{
  const rides=journeyStops.map(a=>trip(a.id))
  const lift=trip('chongli',{lifts:1,distance:0})
  const extra=trip('niseko',{complete:false,distance:25})
  assert(!completed(lift)&&!completed(extra))
  const races=[trip('niseko',{mode:'race',gates:6,medal:'silver',score:5000}),
    trip('niseko',{mode:'race',gates:8,medal:'gold',score:3000}),trip('niseko',{mode:'race',gates:8,medal:'gold',score:3300})]
  const sum=totals([...rides,lift,extra,...races],preset)
  assert.equal(sum.full,17)
  assert.equal(sum.visits,14)
  assert.equal(sum.distance,17025)
  assert.equal(sum.lifts,1)
  assert.equal(sum.stopCount,14)
  assert.equal(sum.races.get('niseko').score,3300)
  assert.equal(sum.gold,1)
  assert.equal(sum.countries,new Set(journeyStops.map(s=>s.code)).size)
})
test('read-only storage still permits temporary favorites and deduplicated run records',()=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const previous=globalThis.window
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('unavailable')}})
    globalThis.window=new EventTarget()
    assert.equal(writeLocal('history','broken'),false)
    assert.deepEqual(history(),[])
    const f={name:home.name,resort:home.id}
    assert(toggleFavorite(f))
    assert(isFavorite(home.id))
    assert(!toggleFavorite(f))
    assert.deepEqual(favorites(),[])
    installLog()
    for(const tripInfo of [trip(home.id),trip(home.id),trip('bad',{id:'bad',duration:-3})]){
      window.dispatchEvent(new CustomEvent('iskiing:run',{detail:tripInfo}))
    }
    assert.deepEqual(history(),[trip(home.id)])
  }finally{
    if(before)Object.defineProperty(globalThis,'localStorage',before)
    else delete globalThis.localStorage
    if(previous)globalThis.window=previous
    else delete globalThis.window
  }
})
