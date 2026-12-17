/** Run the real motion integrator against exported snow triangles and the
 * same mobile terrain field as the browser, without creating a WebGL canvas.
 * --all runs each global site's default piste plus its race course.
 * --routes expands explicit sites to every accessible segment.
 * --both keeps both equipment choices in an inventory run.
 * --traffic includes actual resort traffic on free runs.
 * --showcase validates the starting points, gear and techniques of the
 * selections published on the landing page, from entry to end of leg.
 */
import { readFileSync,writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { BufferAttribute,BufferGeometry,Matrix4,Scene,Vector3 } from 'three'
import { areas, load } from './global-harness.mjs'
import { HeightField, clamp } from '../src/scene/field.ts'
import { createNetwork } from '../src/lodge/network.ts'
import { Trail, raceRun } from '../src/ride/course.ts'
import { Skater } from '../src/ride/dynamics.ts'
import { RideTraffic } from '../src/ride/fleet.ts'
import { Overtake } from '../src/ride/overtake.ts'
import { Joint } from '../src/ride/pattern.ts'
import { poseSuit } from '../src/ride/rig.ts'

const args=process.argv.slice(2)
const all=args.includes('--all'), routes=args.includes('--routes')
const showcase=args.includes('--showcase')?await import('../src/earth/trials.ts'):undefined
const selections=showcase?[...showcase.scenes,...showcase.skills]:undefined
const crowd=args.includes('--traffic')||!!selections
const explicit=args.filter(x=>!x.startsWith('--'))
const focus=process.env.RIDE_FOCUS?JSON.parse(readFileSync(process.env.RIDE_FOCUS)):undefined
const names=selections?[...new Set(selections.map(s=>s.resort))]:focus?[...new Set(focus.map(r=>r.id))]:
  all?areas.map(a=>a.id):explicit.length?explicit:['yunding','chongli','qianhai','whistler','dolomiti']
const dt=1/90, report=[],errors=[]
const pose=Array.from({length:Joint.count},()=>new Matrix4())
const point=new Vector3()
async function yunding() {
  await MeshoptDecoder.ready
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const model=await io.read('public/resorts/yunding/model.glb')
  const n=model.getRoot().listNodes().find(n=>n.getName()==='Snowfield')
  const p=n.getMesh().listPrimitives()[0], m=new Matrix4().fromArray(n.getWorldMatrix())
  const src=p.getAttribute('POSITION'), out=new Float32Array(src.getCount()*3)
  const v=new Vector3(),xyz=[]
  for(let i=0;i<src.getCount();i++)v.fromArray(src.getElement(i,xyz)).applyMatrix4(m).multiplyScalar(1000).toArray(out,i*3)
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(out,3))
  g.setIndex(new BufferAttribute(p.getIndices().getArray(),1))
  return {field:new HeightField(g),atlas:JSON.parse(readFileSync('public/resorts/yunding/atlas.json')),hero:'1A'}
}
function global(id) {
  const area=areas.find(a=>a.id===id)
  assert(area,id)
  const {field,board,resort}=load(area,true)
  return {field,atlas:board.atlas,hero:resort.hero}
}
const round=n=>Math.round(n*1000)/1000
function fleet(atlas,field,hero) {
  // Traffic creates a contact texture in the browser. This headless run
  // needs only its movement clock, so skip rasterisation.
  const previous=globalThis.document
  globalThis.document={createElement(){return {getContext(){return {
    createRadialGradient(){return {addColorStop(){}}},fillRect(){},
  }}}}}
  try {
    const traffic=new RideTraffic({scene:new Scene(),atlas,field})
    traffic.hero=hero
    traffic.focus(false)
    return traffic
  } finally {
    if (previous) globalThis.document=previous
    else delete globalThis.document
  }
}
function ride(id,run,net,atlas,field,gear,race,options={}) {
  const trail=new Trail(run,net.paths.get(run.id),field)
  const collisions=[]
  const s=new Skater(trail,atlas,options.at??0,gear,race,(msg,cue)=>{
    if (cue==='fall') collisions.push([step,round(s.s),msg])
  })
  const traffic=crowd&&!race?fleet(atlas,field,s.rider):undefined
  const overtake=traffic?new Overtake(atlas):undefined
  s.startGliding()
  let step=0,jumps=0,maxRise=0,maxShift=0,highest=0,lowest=90
  const prev=s.rider.pos.clone()
  const input={turn:0,push:.42,brake:0}
  while (!s.done && step<1e6) {
    if (race && step%4===0) {
      const gate=s.race.next
      const w=Math.max(trail.width,trail.room(s.d),gate?Math.abs(gate.x)+gate.half:0)
      input.turn=gate?clamp((gate.x-s.x)*1.525/w,-.8,.8):0
    }
    const wasAir=s.air,lap=s.lap
    traffic?.advance(dt)
    const cruise=race?input:s.cruise(options.skill)
    s.step(dt,traffic?overtake.steer(s,cruise,traffic.nearby):cruise)
    if (traffic) {
      if (step%3===2) s.avoid(traffic.nearby,true)
      if (step%6===5) traffic.flush()
    }
    const r=s.rider
    if (!wasAir && s.air) jumps++
    if (lap===s.lap) {
      maxRise=Math.max(maxRise,r.pos.y-prev.y)
      maxShift=Math.max(maxShift,r.pos.distanceTo(prev))
    }
    highest=Math.max(highest,r.air)
    lowest=Math.min(lowest,s.speed)
    prev.copy(r.pos)
    step++
    if (step%90===1 || s.done) {
      assert(Number.isFinite(s.s+s.x+s.speed+s.drop+r.pos.y+r.direction.z+r.normal.x+r.forward.z))
      if (!all || step%900===1) {
        poseSuit(pose,r,s.form,false)
        for (const m of pose) assert(m.elements.every(Number.isFinite))
        point.setFromMatrixPosition(pose[Joint.Head])
        assert(point.distanceTo(r.pos)<3.1)
      }
    }
  }
  assert(s.done,'did not finish '+run.id)
  if (race) {
    assert.equal(s.race.index,8,'a gate plane was skipped')
    assert.equal(s.race.gates.length,8)
    assert(s.limit===500 || s.race.laps===4)
  }
  return {id,run:run.id,gear,skill:options.skill,at:options.at,length:round(s.s),time:round(s.clock),max:round(s.maxSpeed),min:round(lowest),
    jumps,height:round(highest),falls:s.falls,maxStep:round(maxShift),maxRise:round(maxRise),
    gates:s.race?.hits, laps:s.race?.laps,collisions:collisions.length?collisions:undefined}
}
const start=performance.now()
for (const [index,id] of names.entries()) {
  try {
    const {field,atlas,hero}=id==='yunding'?await yunding():global(id)
    const net=createNetwork(atlas)
    const runs=atlas.routes.filter(r=>net.paths.has(r.id))
    assert(runs.length && net.paths.has(hero),'no playable default route')
    if (selections) {
      for (const opts of selections.filter(s=>s.resort===id)) {
        const run=runs.find(r=>r.id===opts.route)
        assert(run,id+' / '+opts.route)
        const result=ride(id,run,net,atlas,field,opts.gear,false,opts)
        console.log(id,opts.route,opts.skill??'-',result.time+'s',result.falls+' falls')
        report.push(result)
      }
      continue
    }
    const play=focus?runs.filter(r=>focus.some(f=>f.id===id && f.run===r.id)):routes?runs:runs.filter(r=>r.id===hero)
    const races=Array.from(new Set(play.map(r=>raceRun(atlas,net,r.id))))
    const testGear=all && !args.includes('--both')?[index%2?'board':'skis']:['board','skis']
    for (const gear of testGear) {
      for (const r of play) report.push(ride(id,r,net,atlas,field,gear,false))
      for (const r of races) report.push(ride(id,r,net,atlas,field,gear,true))
    }
    if (all?(index+1)%(routes?50:250)===0:true) console.log('traversed',index+1,id,'site(s)',report.length,'runs in',round((performance.now()-start)/1000),'s')
  } catch (err) {
    if (errors.length<7) console.error(id,err)
    errors.push([id,String(err)])
  }
}
const total=key=>round(report.reduce((a,r)=>a+r[key],0))
const worst=key=>[...report].sort((a,b)=>b[key]-a[key])[0]
const races=report.filter(r=>r.gates!=null)
console.log({sites:names.length,actions:report.length,races:races.length,km:total('length')/1000,
  falls:total('falls'),jumps:total('jumps'),gold:races.filter(r=>r.gates===8).length,
  fails:errors.length,ms:round(performance.now()-start)})
console.log('largest frame shift',worst('maxStep'),'most air',worst('height'))
if (process.env.RIDE_REPORT) writeFileSync(process.env.RIDE_REPORT,JSON.stringify({errors,report}))
assert.equal(errors.length,0)
if (selections || process.env.RIDE_PERFECT) {
  assert.equal(total('falls'),0,'unexpected falls')
  assert(races.every(r=>r.gates===8),'a full run missed one or more gates')
}
