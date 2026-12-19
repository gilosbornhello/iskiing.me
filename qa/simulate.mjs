/** Run the actual cruise, traffic, junction and result code to a full stop.
 * No GPU in this check. Only drawing of the under-ski contact shadow is omitted. */
import { strict as assert } from 'node:assert'
import { Scene } from 'three'
import { exhibitAreas as areas,load } from './global-harness.mjs'
import { carveLink } from '../src/data/featured.ts'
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
export function simulate(id,record,touch,mode='all',log=console.log){
 const summary={trips:0,legs:0,lifts:0,falls:0,meters:0}
 const area=areas.find(a=>a.id===id)
 const {board,resort,field}=load(area,touch)
 try{
 const {atlas}=board
 const model=prepareExhibit(resort,atlas)
 useResort(model)
 const net=createNetwork(atlas)
 const plan=net.decode(record.plan)
 assert.equal(net.encode(plan),record.plan)
 assert(plan.some((s,i)=>i>0&&i<plan.length-1&&s.key.startsWith('L')))
 // The carve link is free skiing. Stop the check after the first real descent,
 // before the engine takes an unplanned branch (which can continue indefinitely).
 for(const run of mode==='carve'||mode==='opening'?['carve']:mode==='linked'?['board','skis']:['board','skis','carve']){
   const carve=run==='carve',gear=carve?'board':run
   const settings={resort:id,gear,mode:'play',suit:'#e85d24',route:plan[0].key,at:0,plan,cruise:true,chair:false}
   if(carve){
     const q=new URLSearchParams(carveLink(id))
     Object.assign(settings,{suit:q.get('suit'),route:q.get('route'),at:Number(q.get('at')),skill:q.get('skill'),plan:[]})
   }
   const world={atlas,field,scene:new Scene()}
   const traffic=new RideTraffic(world)
   if(touch)assert.equal(traffic.riders.length,record.riders)
   if(touch)assert.equal(traffic.carriers.length,record.carriers)
   const result=[],seen=[settings.route]
   let ended=0
   const session=new Session(world,net,traffic,settings,{cue(message,type){
     if(type==='fall')console.warn('Fall',id,gear,session.guide.key,session.progress,message)
   },open(){seen.push(session.guide.key)},record:r=>result.push(r),finish(){ended++}})
   session.start()
   const dt=1/90
   const launch=session.guest.pos.y
   let low=launch,climb=0,drop=0
   for(let step=0;step<(mode==='opening'?720:90*3600)&&!session.finished&&(!carve||!result.length);step++){
     session.step(dt,neutral)
     if(carve&&!result.length&&step<8*90){
       const y=session.guest.pos.y
       low=Math.min(low,y)
       climb=Math.max(climb,y-low)
       drop=launch-y
     }
     if(step%3===2)traffic.flush()
     if(step%90===0)assert(Number.isFinite(session.guest.pos.lengthSq()+session.progress+session.time),id)
   }
   if(mode==='opening'){
     assert(!result.length&&drop>3&&climb<.85,id+' unsuitable opening')
     return {drop,climb}
   }
   if(carve){
     assert.equal(result[0]?.route,settings.route,id+' did not reach the end of the carve line')
     assert.equal(result[0].gear,'board')
     assert(drop>2 && climb<1,id+' opening eight seconds: drop '+drop+', climb '+climb)
   }else{
     assert.equal(ended,1,id+' '+gear+' approach '+session.guide.key+' '+session.progress)
     assert.deepEqual(seen,plan.map(l=>l.key))
   }
   const sum=k=>result.reduce((n,r)=>n+r[k],0)
   const lifts=sum('lifts'),falls=sum('falls'),distance=Math.round(sum('distance'))
   assert((carve||lifts>0)&&distance>0,id+' incomplete '+JSON.stringify(result.map(r=>[r.route,r.distance,r.lifts])))
   log(id,gear,carve?1:seen.length,'legs',lifts,'lift(s)',distance,'m',falls,'fall(s)')
   summary.trips++
   summary.legs+=carve?1:seen.length
   summary.lifts+=lifts
   summary.falls+=falls
   summary.meters+=distance
 }
 return summary
 }finally{field.geometry.dispose()}
}
