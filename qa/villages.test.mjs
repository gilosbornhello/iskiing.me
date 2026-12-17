import test from 'node:test'
import assert from 'node:assert/strict'
import {exhibitAreas,load,read,catalog} from './global-harness.mjs'
import {Directory} from '../src/lodge/domain.ts'
import {mapPlaces,findPlaces,categories} from '../src/lodge/places.ts'
import {buildings,townGeometry} from '../src/lodge/settlement.ts'
import {collections,mappedStops,regionOf,villageFile,villageIds} from '../src/data/series.ts'
import {exhibits} from '../src/data/exhibits.generated.ts'
import {regions} from '../src/lodge/regions.generated.ts'
import {fieldLinks} from '../src/data/field-links.ts'
import {stories} from '../src/data/stories.ts'

const object=/^(node|way|relation)\/[1-9]\d*$/
const layer=id=>JSON.parse(read('..'+villageFile(id)))
const byId=new Map(exhibitAreas.map(a=>[a.id,a]))

test('each featured map has its own region, official ground sites and flight references stay separate',()=>{
  assert.deepEqual(Object.keys(regions).sort(),Object.keys(stories).sort())
  for(const [id,item] of Object.entries(stories))assert.equal(regions[id],item.region)
  const international=['JP','EU','NA','NZ'].flatMap(k=>collections[k])
  assert.deepEqual(Object.keys(fieldLinks).sort(),[...international].sort())
  for(const id of international){
    const [title,url]=fieldLinks[id]
    assert.ok(title.startsWith(mappedStops.includes(id)?'雪场官网':'山区资料'),id)
    assert.equal(new URL(url).protocol,'https:')
    assert.ok(!url.includes('?') && !url.includes('#'))
  }
})

test('all 84 overseas ground areas have named and attributed pins, no imaginary villages in flight zones',()=>{
  const rows={},objects=new Set()
  assert.equal(new Set(mappedStops).size,84)
  for(const id of mappedStops){
    const {features,places,source,license,via,snapshot,type}=layer(id)
    assert.equal(type,'FeatureCollection')
    assert.equal(snapshot,catalog.date)
    assert.equal(source,'https://www.openstreetmap.org/copyright')
    assert.match(via,/^https:\/\/docs\.protomaps\.com\//)
    assert.match(license,/\/odbl\/1-0\//)
    assert.equal(features.length,exhibits[id].buildings)
    assert.equal(places.length,exhibits[id].landmarks)
    assert.equal(!!features.length,villageIds.includes(id),id)
    assert.ok(places.length>0 && places.length<=24 && features.length<=52)
    assert.equal(new Set(places.map(p=>p[0])).size,places.length)
    assert.equal(new Set(features.map(f=>f.id)).size,features.length)
    const row=(rows[regionOf(id)]??=[0,0,0,0])
    row[0]++
    row[1]+=places.length
    row[2]+=features.length
    if(features.length)row[3]++
    for(const [ref] of places)objects.add(ref)
    for(const shape of features){
      assert.match(shape.id,object)
      assert.equal(shape.properties.area,id)
      assert.equal(shape.geometry.type,'Polygon')
      const [ring]=shape.geometry.coordinates
      assert.ok(ring.length>=4)
      assert.deepEqual(ring[0],ring.at(-1))
      assert.ok(ring.flat().every(Number.isFinite))
    }
  }
  assert.deepEqual(rows,{JP:[30,271,748,29],EU:[10,240,482,10],NA:[20,350,622,20],NZ:[24,85,96,16]})
  assert.equal(objects.size,945)
  for(const id of collections.NZ.slice(24))assert.equal(villageFile(id),undefined)
})

for(const mobile of [true,false])test('overseas '+(mobile?'phone':'desktop')+' pins have a searchable name, terrain position, nearest lift and finite roofs',()=>{
  for(const id of mappedStops){
    const {field,board,resort,ropes}=load(byId.get(id),mobile)
    try{
      const {features,places}=layer(id)
      const dir=new Directory(board.atlas,resort,board.site)
      const entries=mapPlaces(dir,field,places)
      assert.equal(entries.length,places.length,id)
      const ends=ropes.flatMap(r=>[r.points[0],r.points.at(-1)])
      for(const [i,p] of entries.entries()){
        const [ref,title,alias,type,lon,lat,key,at,metres]=places[i]
        const loc=id+' '+ref
        assert.match(ref,object)
        assert.equal(p.id,'map-'+ref[0]+ref.split('/')[1])
        assert.equal(p.osm,ref)
        assert.ok(title.trim() && categories[p.kind])
        assert.ok(findPlaces(entries,p.kind,alias||title).includes(p),loc)
        assert.deepEqual(p.geo,[lon,lat])
        assert.ok(p.position.every(Number.isFinite),loc)
        const [x,,z]=p.position
        const [a,b]=dir.geographic(p.position)
        assert.ok(Math.abs(a-lon)+Math.abs(b-lat)<1e-6,loc)
        assert.equal(p.route,key)
        const l=dir.lines.get(key)
        assert.equal(l.level,'lift')
        assert.ok(at===0||at===1)
        const dist=([x2,,z2])=>Math.hypot(x-x2,z-z2)
        const rope=ropes.find(r=>r.id===l.item.id)
        const d=dist(rope.points.at(at?-1:0))
        assert.equal(metres,Math.round(d),loc)
        assert.ok(Math.abs(dist(l.point(at))-d)<3,loc+' cable position')
        assert.ok(d<=(['山峰','雪场标注'].includes(type)?381:301),loc+' '+d)
        assert.ok(d<=Math.min(...ends.map(dist))+.001,loc+' nearest '+d)
      }
      const blocks=buildings(dir,field,features,entries)
      assert.equal(blocks.length,features.length)
      for(const {base,roof,eaves} of blocks){
        assert.ok(roof.center.every(Number.isFinite) && Number.isFinite(roof.heading))
        assert.ok(roof.width>0 && roof.peak>=eaves && eaves>base,id)
      }
      for(const group of townGeometry(blocks)){
        for(const attr of Object.values(group.attributes))assert.ok(attr.array.every(Number.isFinite),id)
        group.dispose()
      }
    }finally{field.geometry.dispose()}
  }
})
