import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { decodeStops, findTransport, loadTransport, getDriveRoute } from '../src/global/transport.ts'

const read=name=>readFileSync(new URL('../public/global/transport/'+name,import.meta.url))
const json=name=>JSON.parse(gunzipSync(read(name)))
const index=JSON.parse(read('index.json'))
const catalog=JSON.parse(readFileSync(new URL('../public/global/catalog.json',import.meta.url)))
const spherical=([lon1,lat1],[lon2,lat2])=>{
  const degrees=Math.PI/180
  const h=Math.sin((lat1-lat2)*degrees*.5)**2+
    Math.cos(lat1*degrees)*Math.cos(lat2*degrees)*Math.sin((lon1-lon2)*degrees*.5)**2
  return 12742*Math.asin(Math.sqrt(h))
}

test('each country database validates; overview IDs refer to unchanged country records',()=>{
  const rows=new Map()
  const files=readdirSync(new URL('../public/global/transport/',import.meta.url)).filter(f=>f.endsWith('.bin'))
  const expected=Object.keys(index.scopes).map(scope=>(scope==='*'?'world':scope.toLowerCase())+'.bin')
  assert.deepEqual(files.sort(),[...expected,'routes.bin'].sort())
  const worlds=decodeStops(json('world.bin'),'*')
  for(const area of catalog.areas)assert.ok(index.scopes[area.code],area.code)
  for(const [scope,count] of Object.entries(index.scopes)){
    const name=(scope==='*'?'world':scope.toLowerCase())+'.bin'
    const raw=read(name)
    assert.equal(raw.length,count.bytes)
    assert.equal(createHash('sha256').update(raw).digest('hex'),count.sha256)
    if(scope==='*')continue
    const stops=decodeStops(JSON.parse(gunzipSync(raw)),scope)
    assert.equal(stops.length,count.air+count.rail+count.highspeed)
    for(const stop of stops){
      assert.equal(stop.code,scope)
      assert.ok(!rows.has(stop.id),stop.id)
      assert.match(stop.id,/^[a-z0-9-]{1,48}$/)
      assert.ok(stop.name&&stop.local&&Array.isArray(stop.aliases))
      assert.doesNotMatch([stop.name,stop.region,stop.local,...stop.aliases].join(''),/[<>"]/)
      assert.match(stop.source,/^https:\/\/(?:ourairports\.com|www\.geonames\.org|www\.openstreetmap\.org)\//)
      rows.set(stop.id,stop)
    }
  }
  assert.ok(rows.size>70000)
  const airports=worlds.filter(s=>s.kind==='airport')
  assert.ok(airports.length>=4000)
  assert.equal(airports.length,new Set(airports.map(s=>s.iata)).size)
  assert.equal(airports.length,[...rows.values()].filter(s=>s.kind==='airport').length)
  for(const stop of worlds)assert.deepEqual(stop,rows.get(stop.id))
})

test('China preserves rail attribution, province labels, and airport names',()=>{
  const data=json('cn.bin')
  const stops=decodeStops(data,'CN')
  assert.ok(stops.filter(s=>s.kind==='highspeed').length>500)
  assert.ok(stops.filter(s=>s.kind==='rail').length>5000)
  for(const stop of stops){
    if(stop.kind==='airport')assert.match(stop.name,/机场$/)
    else {
      assert.ok(stop.region)
      assert.match(stop.source,/openstreetmap\.org\/node\/\d+$/)
    }
  }
  for(const [node,route] of Object.entries(index.expressRelations)){
    assert.match(node,/^n\d+$/)
    assert.match(route,/^r\d+$/)
  }
  const base=data.rows[0]
  for(const [col,value] of [[0,'../'],[1,'1'],[4,'US'],[6,91e6],[7,null],[9,'oops'],[10,'bad']]){
    const row=base.slice()
    row[col]=value
    assert.throws(()=>decodeStops({...data,rows:[row]},'CN'),/无效/)
  }
})

test('Chinese, native, romanized, and IATA names resolve offline',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(read(path.replace('/global/transport/',''))))
  for(const [input,expected] of [
    ['崇礼','rail-chongli'],['太子城站','rail-taizicheng'],['Taizicheng','rail-taizicheng'],
    ['张家口站','rail-zhangjiakou'],['清河','rail-qinghe'],['北京北高铁站','rail-beijingbei'],
    ['宁远机场','air-zqz'],['ZQZ','air-zqz'],['ＰＥＫ','air-pek'],['大兴国际机场','air-pkx'],
    ['札幌駅','rail-g6930927'],['越后汤泽','rail-g7550644'],['Zürich Airport','air-zrh'],
  ]){
    const results=await findTransport(input)
    assert.ok(results.some(s=>s.id===expected),input+' missing '+expected)
  }
  assert.deepEqual(await findTransport('  '),[])
  await assert.rejects(loadTransport('../'),/无效/)
  const china=await loadTransport('cn')
  assert.equal(china,await loadTransport('CN'))
  for(const id of ['rail-chongli','rail-taizicheng','rail-zhangjiakou']){
    assert.equal(china.find(r=>r.id===id)?.kind,'highspeed')
  }
})

test('every two-way route joins a connected drive-up point to a resort parking area',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(read(path.replace('/global/transport/',''))))
  const data=json('routes.bin')
  const rows=new Map(decodeStops(json('cn.bin'),'CN').map(stop=>[stop.id,stop]))
  assert.equal(createHash('sha256').update(read('routes.bin')).digest('hex'),index.routes.sha256)
  assert.equal(Object.keys(data.pairs).length,index.routes.pairs)
  assert.ok(index.routes.pairs>=70)
  let asymmetric=0
  for(const [key,pair] of Object.entries(data.pairs)){
    const [stop,area]=key.split('/')
    const node=rows.get(stop)
    assert.ok(node&&catalog.areas.some(a=>a.id===area))
    assert.deepEqual(await getDriveRoute(stop,area),pair)
    assert.deepEqual(pair.to.points[0],pair.from.points.at(-1))
    assert.deepEqual(pair.to.points.at(-1),pair.from.points[0])
    assert.ok(spherical([node.lon,node.lat],pair.to.points[0])<1.5,key)
    if(pair.to.km!==pair.from.km)asymmetric++
    for(const leg of [pair.to,pair.from]){
      const distance=leg.points.slice(1).reduce((n,p,i)=>n+spherical(leg.points[i],p),0)
      assert.ok(Math.abs(distance-leg.km)<Math.max(.05,.025*leg.km),key)
      assert.ok(leg.minutes>0&&leg.km*60/leg.minutes<100,key)
    }
  }
  assert.ok(asymmetric>10)
  const pair=await getDriveRoute('rail-taizicheng','genting')
  assert.deepEqual(await getDriveRoute('rail-taizicheng','yunding'),pair)
  assert.deepEqual(await getDriveRoute('rail-taizicheng','chongli'),pair)
  assert.deepEqual(await getDriveRoute('rail-chongli','chongli'),await getDriveRoute('rail-chongli','wanlong'))
  assert.equal(await getDriveRoute('air-yvr','wanlong'),undefined)
  assert.equal(await getDriveRoute('constructor','__proto__'),undefined)
})
