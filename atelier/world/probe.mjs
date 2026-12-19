/** Probe every eligible area before allocating places in the collection.
 * Run from the repository root with node --import tsx atelier/world/probe.mjs.
 * Work can be split into SHARDS processes, setting SHARD from zero. */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { catalog, load } from '../../qa/global-harness.mjs'
import { stories, circuits } from '../../src/data/stories.ts'
import { createNetwork } from '../../src/lodge/network.ts'
import { prepareExhibit } from '../../src/global/exhibit.ts'
import { choose } from '../itineraries.mjs'
import { profile, opening, selectShot, screen } from '../camera-marks.mjs'
import { candidates, work, shard } from './selection.mjs'

const order=(a,b)=>b.length-a.length
function take(ids,count){
  const pool=Array.from(new Set(ids))
  assert(pool.length)
  return Array.from({length:count},(_,i)=>pool[i%pool.length])
}
function programme(a,models){
  const {id}=a
  const {board,resort}=models[0]
  const route=choose(board,a)
  assert(route.length>=220,'circuit too short')
  const net=createNetwork(models[1].board.atlas)
  for(const code of [route.plan,route.route+','+route.route]){
    assert.equal(net.encode(net.decode(code)),code,'transfer differs between meshes')
  }
  const {runs,lifts}=board
  const featured=runs.filter(r=>r.length>=Math.min(260,a.longest*.6)).sort(order)
  const named=featured.filter(r=>!/^未命名|^\*$/.test(r.name))
  const main=featured.find(r=>r.id===route.hero)
  const keys=take([main,featured[0],...['advanced','intermediate','easy'].map(level=>named.find(r=>r.level===level)),
    ...route.cycle.map(([key])=>featured.find(r=>r.id===key)),...named,...featured].filter(Boolean).map(r=>r.id),8)
  assert(new Set(keys).size>=2,'not enough usable lines')
  const lines=take([route.lift,...lifts.filter(l=>!l.surface).sort(order).map(l=>l.id),...lifts.map(l=>l.id)],3)
  const seed=Array.from(id).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,1)
  const label=key=>{
    const text=key.startsWith('L')?lifts.find(l=>l.id===key.slice(1)).name:runs.find(r=>r.id===key).name
    return !text||/^未命名|^\*$/.test(text)?key:text
  }
  const title=label('L'+route.lift)+' ↑  ·  '+label(route.hero)+' ↓  ·  '+(route.length/1000).toFixed(2)+' km'
  const story=stories[id]={name:a.name,english:a.local||a.name,region:[a.country,a.region||a.city].filter(Boolean).join(' · '),
    title,paths:keys,lifts:lines,yaw:(seed%23-11)*3/100,slope:(15+seed%21)/100,cycle:route.cycle}
  const pair=circuits[id]=[route.hero,route.lift]
  const show=prepareExhibit(resort,board.atlas,{}).show
  const probes=Object.fromEntries([...new Set(keys)].map(k=>[k,models.map(m=>profile(m,k))]))
  const {key,at,slope,rise}=opening(probes,keys)
  assert(slope>.04 && rise<.25,'no clean carving launch')
  const cuts={}
  for(const [i,scene] of show.entries()){
    if(!scene.path||scene.path.startsWith('L'))continue
    const cut=selectShot(probes[scene.path],scene)
    assert(cut&&cut.slope>0&&cut.rise<=.5&&cut.remaining>cut.seconds,'short camera track')
    const check=screen(probes[scene.path],cut)
    assert(check.drop>0&&check.spare>.12&&check.climb<1.8,'uneven camera track')
    if(cut.at!==scene.at||cut.seconds!==scene.duration)cuts[i+1]=[cut.at,cut.seconds]
  }
  return {v:1,date:catalog.date,id,story,pair,cuts,launch:[key,at],plan:route.plan,descent:route.length}
}

mkdirSync(work,{recursive:true})
let count=0,passed=0
for(const a of shard(candidates)){
  const path=work+'/'+a.id+'.json'
  if(process.env.RESUME&&existsSync(path))continue
  const models=[]
  let result
  try{
    for(const mobile of [true,false])models.push(load(a,mobile))
    result=programme(a,models)
    passed++
  }catch(error){
    if(error.code!=='ERR_ASSERTION')throw error
    result={id:a.id,rejected:error.message}
  }finally{
    for(const m of models)m.field.geometry.dispose()
    delete stories[a.id]
    delete circuits[a.id]
  }
  writeFileSync(path,JSON.stringify(result))
  if(++count%20===0)console.log(count,'screened',passed,'qualified',a.id)
}
console.log(count,'screened',passed,'qualified')
