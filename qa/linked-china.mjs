/** Run the actual cruise, traffic, junction and result code to a full stop.
 * No GPU in this check. Only drawing of the under-ski contact shadow is omitted. */
import { strict as assert } from 'node:assert'
import { Scene } from 'three'
import { areas,load } from './global-harness.mjs'
import { modelIds } from '../src/data/series.ts'
import { exhibits } from '../src/data/exhibits.generated.ts'
import { createNetwork } from '../src/lodge/network.ts'
import { RideTraffic } from '../src/ride/fleet.ts'
import { Session } from '../src/ride/session.ts'
import { useResort } from '../src/data/resorts.ts'
import { prepareExhibit } from '../src/global/exhibit.ts'
globalThis.document={createElement(name){
 assert.equal(name,'canvas')
 return {getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})}
}}
const neutral={turn:0,push:0,brake:0}
const summary={trips:0,legs:0,lifts:0,falls:0,meters:0}
const ids=process.env.ONLY?.split(',')||modelIds
for(const id of ids){
 const area=areas.find(a=>a.id===id)
 const {board,resort,field}=load(area,true)
 const {atlas}=board
 const model=prepareExhibit(resort,atlas)
 useResort(model)
 const net=createNetwork(atlas)
 const plan=net.decode(exhibits[id].plan)
 assert.equal(net.encode(plan),exhibits[id].plan)
 assert(plan.some((s,i)=>i>0&&i<plan.length-1&&s.key.startsWith('L')))
 for(const gear of ['board','skis']){
   const settings={resort:id,gear,mode:'play',suit:'#e85d24',route:plan[0].key,at:0,plan,cruise:true,chair:false}
   const world={atlas,field,scene:new Scene()}
   const traffic=new RideTraffic(world)
   assert.equal(traffic.riders.length,exhibits[id].riders)
   assert.equal(traffic.carriers.length,exhibits[id].carriers)
   const result=[],seen=[plan[0].key]
   let ended=0
   const session=new Session(world,net,traffic,settings,{cue(){},open(){seen.push(session.guide.key)},record:r=>result.push(r),finish(){ended++}})
   session.start()
   const dt=1/90
   for(let step=0;step<90*3600&&!session.finished;step++){
     session.step(dt,neutral)
     if(step%3===2)traffic.flush()
     if(step%90===0)assert(Number.isFinite(session.guest.pos.lengthSq()+session.progress+session.time),id)
   }
   assert.equal(ended,1,id+' '+gear+' approach '+session.guide.key+' '+session.progress)
   assert.deepEqual(seen,plan.map(l=>l.key))
   const sum=k=>result.reduce((n,r)=>n+r[k],0)
   const lifts=sum('lifts'),falls=sum('falls'),distance=Math.round(sum('distance'))
   assert(lifts>0&&distance>0,id+' incomplete '+JSON.stringify(result.map(r=>[r.route,r.distance,r.lifts])))
   console.log(id,gear,seen.length,'legs',lifts,'lift(s)',distance,'m',falls,'fall(s)')
   summary.trips++
   summary.legs+=seen.length
   summary.lifts+=lifts
   summary.falls+=falls
   summary.meters+=distance
 }
 field.geometry.dispose()
}
console.log(summary)
