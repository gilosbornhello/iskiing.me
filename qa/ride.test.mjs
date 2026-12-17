import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import { createNetwork } from '../src/lodge/network.ts'
import { Way,clamp } from '../src/scene/field.ts'
import { Rider,Carrier } from '../src/scene/motion.ts'
import { Traffic } from '../src/scene/traffic.ts'
import { Clearance } from '../src/ride/clearance.ts'
import { Trail,Slalom } from '../src/ride/course.ts'
import { Skater } from '../src/ride/dynamics.ts'
import { Guide } from '../src/ride/guide.ts'
import { Replay } from '../src/ride/replay.ts'
import { Session } from '../src/ride/session.ts'
import { Overtake } from '../src/ride/overtake.ts'
import { Echo } from '../src/ride/echo.ts'
import { Suit } from '../src/ride/kit.ts'
import { neutral } from '../src/ride/types.ts'

const yunding=JSON.parse(readFileSync(new URL('../public/resorts/yunding/atlas.json',import.meta.url)))
const net=createNetwork(yunding)
const dt=1/90
const forward={...neutral,push:1}, right={...neutral,turn:1}, brake={...neutral,brake:1}
function fixture({length=1080,gradient=.2,gear='skis',race=false,at=0}={}) {
  const y=(z)=>400-gradient*z
  const points=[[0,y(0),0],[0,y(length),length]]
  const run={...yunding.routes.find(r=>r.id==='1B'),points,id:'AA',name:'标定坡',corridor:34}
  const atlas={...yunding,routes:[run],jumps:[],lifts:[]}
  const field={at:(_,z)=>y(z)}
  const trail=new Trail(run,new Way(points),field)
  const cues=[]
  const skier=new Skater(trail,atlas,at,gear,race,(...event)=>cues.push(event))
  skier.startGliding()
  return {skier,trail,atlas,cues}
}
function coast(skier,seconds,input=neutral) {
  for (let i=0;i<Math.round(seconds/dt);i++) skier.step(dt,input)
}
const near=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,a+' is not within '+eps+' of '+b)

test('a near-reversal keeps the camera direction and off-centre skier continuous',()=>{
  const {trail:{run}}=fixture()
  const path=new Way([[0,3,0],[40,0,0],[0,3,.01]])
  const trail=new Trail(run,path,{at:()=>0})
  const pos=trail.sample(33,6,new Vector3())
  const f=trail.heading(33,new Vector3())
  for(let i=1;i<=140;i++) {
    const d=33+i*.1
    const next=trail.sample(d,6,new Vector3())
    const heading=trail.heading(d,new Vector3())
    assert(next.distanceTo(pos)<.6)
    assert(f.angleTo(heading)<.18)
    near(heading.length(),1)
    pos.copy(next)
    f.copy(heading)
  }
})

test('a sub-metre retrace between two aligned spans is not a full revolution',()=>{
  const {trail:{run}}=fixture()
  const path=new Way([[0,0,0],[1.452,0,6.996],[1.652,0,6.496],[-1.681,0,13.929]])
  const trail=new Trail(run,path,{at:()=>0})
  const f=trail.heading(6.1,new Vector3())
  for (let i=1;i<=210;i++) {
    const heading=trail.heading(6.1+i*.01,new Vector3())
    assert(f.angleTo(heading)<.03)
    f.copy(heading)
  }
})

test('steeper terrain adds speed, a full stop holds, then a push restarts',()=>{
  const {skier:flat}=fixture({gradient:.025})
  const {skier:steep}=fixture({gradient:.44})
  coast(flat,5)
  coast(steep,5)
  assert(steep.speed>flat.speed+7)
  coast(steep,3,brake)
  assert.equal(steep.speed,0)
  const at=steep.s
  coast(steep,1,brake)
  assert.equal(steep.s,at)
  coast(steep,1,forward)
  assert(steep.s>at+2)
  assert(steep.maxSpeed>steep.speed)
})

test('left / right directions follow the camera, edge contact causes a recoverable fall',()=>{
  const {skier:s}=fixture()
  coast(s,.38,right)
  assert(s.rider.pos.x<0 && s.x>0)
  coast(s,4, {...right,push:1})
  assert(s.falls>0)
  assert(Math.abs(s.x)<=s.trail.room(s.d))
  coast(s,3)
  assert.equal(s.crashTime,0)
  assert(s.speed>0)
  coast(s,2,{...neutral,turn:-1})
  assert(s.x<8)
})

test('airborne gear swaps preserve motion and all three tricks touch down once',()=>{
  for (const action of ['grab','spin','flip']) {
    const {skier:s,cues}=fixture()
    coast(s,1.5,forward)
    assert(s.jump(action,neutral))
    coast(s,.32)
    assert(s.rider.air>.5)
    const before=[s.speed,s.s,s.rider.pos.toArray(),s.clock,s.rider.air]
    s.equip('board')
    assert.equal(s.rider.board,true)
    assert.deepEqual([s.speed,s.s,s.rider.pos.toArray(),s.clock,s.rider.air],before)
    assert.equal(s.jump('flip',forward),false)
    if (action==='flip') assert(s.rider.flip>.2)
    if (action==='spin') assert(Math.abs(s.rider.spin)>.2)
    if (action==='grab') assert(s.form.grab>.2)
    coast(s,2.4)
    assert.equal(s.rider.air,0)
    assert.equal(s.tricks,1)
    assert(s.score>=100)
    assert.equal(cues.filter(c=>c[1]==='land').length,1)
  }
})

test('colliding with a skier breaks a combo without retriggering during recovery',()=>{
  const {skier:s}=fixture()
  coast(s,2,forward)
  const r=s.rider
  const other={pos:r.pos.clone().addScaledVector(r.direction,.46),air:0,measuredSpeed:4}
  s.avoid([other])
  s.avoid([other])
  assert.equal(s.falls,1)
  assert(s.crashTime>0)
  const {skier:race}=fixture({race:true})
  coast(race,2,forward)
  race.avoid([other])
  assert.equal(race.falls,0)
})

test('cruise can overtake a slower skier without mutating the traffic clock',()=>{
  const {skier:s,trail,atlas}=fixture()
  const run={...trail.run,id:'ZZ',level:'easy',corridor:0,guestCount:1}
  const guest=new Rider(run,trail.path,0,1,trail.ground,atlas)
  guest.progress=15/trail.length
  guest.pose()
  const avoid=new Overtake(atlas)
  let interventions=0,clearance=Infinity
  for (let i=0;i<420;i++) {
    guest.advance(dt)
    const position=guest.pos.clone(),progress=guest.progress
    const turn=avoid.steer(s,forward,[guest])
    assert.equal(guest.progress,progress)
    near(guest.pos.distanceTo(position),0)
    if (turn!==forward) interventions++
    s.step(dt,turn)
    s.avoid([guest],true)
    clearance=Math.min(clearance,guest.pos.distanceTo(s.rider.pos))
  }
  assert(interventions>0)
  assert(clearance>1.4)
  assert.equal(s.falls,0)
  assert(s.fraction>guest.progress)
})

test('scoring uses the gate crossing point, grants streak and speed bonuses, resets on misses',()=>{
  const {trail}=fixture()
  for (const [hits,medal] of [[0,'none'],[4,'bronze'],[6,'silver'],[8,'gold']]) {
    const race=new Slalom(trail)
    let last=0
    for (const g of race.gates) {
      const hit=race.index<hits
      const reward=race.cross(g.s-.2,g.s+.2,hit?g.x-1:99,hit?g.x+1:99,16)
      if (hit) {
        assert.equal(reward.centre,true)
        assert(reward.points>last)
        last=reward.points
      } else assert.equal(race.combo,0)
    }
    assert.equal(race.medal,medal)
    assert.equal(race.bestCombo,hits)
    assert.equal(race.hits,hits)
  }
})

test('split timing and signed gate errors use the same crossing fraction as scoring',()=>{
  const {trail}=fixture()
  const race=new Slalom(trail)
  const first=race.gates[0],second=race.gates[1]
  const pass=race.cross(first.s-.1,first.s+.3,first.x+.7,first.x-.9,17,5,dt)
  near(first.split.offset,.3)
  near(first.split.time,5-.75*dt)
  assert.equal(first.split.points,pass.points)
  assert(first.split.centre)
  race.cross(second.s-.3,second.s+.3,second.x-6,second.x-4,15,8,dt)
  near(second.split.offset,-5)
  near(second.split.time,8-.5*dt)
  assert.equal(second.split.points,0)
  assert.equal(second.mark,'miss')
})

test('best runs preserve animated gear, stops and old records in an independent full-body mesh',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const bank=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>bank.get(key)??null,
    setItem:(key,v)=>bank.set(key,v),
    removeItem:key=>bank.delete(key),
  }})
  try {
    const {atlas,skier:s}=fixture({gear:'board',race:true})
    const world={scene:new Scene(),atlas}
    const echo=new Echo(world)
    echo.reset(s,'sample')
    for(let i=0;!s.done&&i<11000;i++) {
      if (i===100) s.jump('grab',forward)
      if (i===710) s.equip('skis')
      s.step(dt,i>300 && i<650?brake:forward)
      echo.add()
    }
    assert(s.done)
    echo.result({complete:true,gates:s.race.hits,score:s.score,duration:s.clock})
    assert(echo.beaten)
    const key=[...bank.keys()].find(k=>k.startsWith('iskiing.ghost.v1.'))
    const saved=JSON.parse(bank.get(key))
    assert(saved.frames.length<1024)
    assert(saved.frames.some((f,i)=>i>0 && f[1]===saved.frames[i-1][1] && f[0]-saved.frames[i-1][0]>85))
    const frame=saved.frames.find(f=>f[13]>87)
    assert(frame)
    const {skier:next}=fixture({gear:'board',race:true})
    echo.reset(next,'sample')
    next.clock=frame[0]/100
    echo.draw()
    const figure=world.scene.getObjectByName('Personal best')
    assert(figure.visible)
    assert.equal(figure.geometry.drawRange.count,Infinity)
    const local=new Suit({value:0})
    local.wear(true,'#f46332',true)
    assert.notEqual(local.mesh.geometry,figure.geometry)
    assert.equal(figure.geometry.drawRange.count,Infinity)
    assert(figure.skeleton.bones.every(b=>b.matrix.elements.every(Number.isFinite)))
    const old=saved.frames.map(f=>f.slice(0,8))
    bank.set(key,JSON.stringify({...saved,frames:old}))
    echo.reset(next,'sample')
    assert(echo.best)
    echo.draw()
    assert(figure.visible)
    assert(figure.skeleton.bones.every(b=>b.matrix.elements.every(Number.isFinite)))
    bank.set(key,JSON.stringify({...saved,frames:old.reverse()}))
    echo.reset(next,'sample')
    assert.equal(echo.best,undefined)
    assert(!figure.visible)
  } finally {
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  }
})

test('8/8 is reachable under ordinary steering on both board types',()=>{
  for (const gear of ['board','skis']) {
    const {skier:s}=fixture({gear,race:true})
    for (let i=0;!s.done&&i<11000;i++) {
      const e=(s.race.next?.x??0)-s.x
      s.step(dt,{push:.32,turn:clamp(e*.105,-.85,.85),brake:0})
    }
    assert.equal(s.s,500)
    assert.equal(s.race.hits,8)
    assert.equal(s.falls,0)
    assert.equal(s.race.medal,'gold')
    assert(s.score>2000)
  }
})

test('500 m course clamps a late start, short pistes use bounded laps and eight distinct gates',()=>{
  const {skier:long}=fixture({at:.94,race:true})
  near(long.start,580)
  for (const length of [7.81,54.1,99.99,100,117,250,360.12,499.999,500,811]) {
    const {skier:s}=fixture({length,race:true})
    const race=s.race
    assert.equal(race.gates.length,8)
    assert.equal(race.distance,length<100?length*4:500)
    assert(race.laps<=5)
    for (let i=1;i<8;i++) assert(race.gates[i].s>race.gates[i-1].s)
    coast(s,120,forward)
    assert(s.done)
    assert.equal(race.index,8)
    assert.equal(s.lap,race.laps-1)
    near(s.drop,s.s*.2,.32)
  }
})

test('a six-second replay restores all original live poses and equipment',()=>{
  const {skier:s,atlas,trail}=fixture()
  const guest=new Rider(trail.run,trail.path,0,1,trail.ground,atlas)
  const lift=yunding.lifts[0]
  const cabin=new Carrier(lift,new Way(lift.loop,true),0)
  const replay=new Replay({guests:[guest,cabin]},atlas)
  for (let i=0;i<11*90;i++) {
    if (i===720) s.equip('board')
    s.step(dt,forward)
    guest.advance(dt)
    cabin.advance(dt)
    replay.add(s,'#ffffff')
  }
  const bank=[guest.progress,cabin.progress,s.s,s.clock,s.rider.pos.toArray()]
  assert.equal(replay.begin(),true)
  near(replay.duration,6)
  assert.equal(replay.shadow.board,false)
  replay.seek(.9)
  assert.equal(replay.shadow.board,true)
  assert.equal(s.rider.board,true)
  replay.close()
  assert.deepEqual([guest.progress,cabin.progress,s.s,s.clock,s.rider.pos.toArray()],bank)
  assert.equal(replay.shadow,undefined)
})

test('the navigator follows a valid lift plan and accepts explicit branch overrides',()=>{
  const plan=net.decode('6A~0~100000,5A~0~100000,3A~0~100000,L3~0~100000,3A~0~100000')
  assert.equal(plan.length,5)
  const guide=new Guide(net,plan)
  guide.open('6A',0)
  for (const key of ['5A','3A','L3','3A']) {
    const action=guide.advance(1,true)
    assert.equal(action.next.to,key)
    guide.depart(action.next)
  }
  assert(guide.advance(1,true).finish)
  const other=new Guide(net,plan)
  other.open('6A',0)
  const fork=net.exits('6A').find(e=>e.to==='6B')
  other.choose(fork)
  assert.equal(other.count,0)
  assert.equal(other.advance(fork.at-.001,false),undefined)
  const next=other.advance(fork.at,false)
  assert.equal(next.next.to,'6B')
  other.depart(next.next)
  assert.equal(other.key,'6B')
})

test('instant replay keeps the preceding piste and equipment across a continuous transfer',()=>{
  const {skier:s,atlas}=fixture()
  const replay=new Replay({guests:[]},atlas)
  for (let i=0;i<630;i++) {
    s.step(dt,neutral)
    replay.add(s,'#ffffff')
  }
  const {skier:next}=fixture({gear:'board'})
  replay.add(next,'#ea5510',true)
  for (let i=0;i<90;i++) {
    next.step(dt,neutral)
    replay.add(next,'#ea5510')
  }
  const snapshot=[s.s,s.clock,next.s,next.clock]
  assert(replay.begin())
  near(replay.duration,6)
  assert.equal(replay.segment,s)
  assert.equal(replay.shadow.board,false)
  assert.equal(replay.suit,'#ffffff')
  replay.seek(1)
  assert.equal(replay.segment,next)
  assert.equal(replay.shadow.board,true)
  assert.equal(replay.suit,'#ea5510')
  replay.seek(.2)
  assert.equal(replay.segment,s)
  replay.close()
  assert.equal(replay.segment,undefined)
  assert.deepEqual([s.s,s.clock,next.s,next.clock],snapshot)
  replay.add(s,'#ffffff')
  assert(!replay.available)
})

test('straight ahead can be undone and repeated connections keep their own entry points',()=>{
  const first={from:'6A',to:'6B',at:.35,enter:.1,turn:.2,gap:0,kind:'fork'}
  const second={...first,at:.73,enter:.5}
  const last={...first,at:.985,enter:.8}
  const network={items:net.items,exits:()=>[first,second,last],next:()=>last,length:()=>500}
  const guide=new Guide(network,[{key:'6A',start:0,end:.61}])
  guide.open('6A',.25)
  guide.choose()
  assert.equal(guide.count,0)
  assert.equal(guide.stay,true)
  assert.equal(guide.nearby[0],first)
  assert.equal(guide.resolve('6B'),first)
  assert.equal(guide.resolve(guide.value(second)),second)
  assert.equal(guide.resolve(guide.value(last)),last)
  guide.advance(.36,true)
  assert.equal(guide.stay,false)
  guide.choose()
  guide.choose(second)
  assert.equal(guide.stay,false)
  assert.equal(guide.advance(.73,false).next.enter,.5)
  guide.open('6A',.83)
  guide.choose()
  assert.equal(guide.advance(1,true).finish,true)
})

test('crossing a close fork preserves the actual position, bearing and edge before easing into the lane',()=>{
  const {skier:before,atlas,trail}=fixture()
  coast(before,2)
  coast(before,.48,right)
  coast(before,.22)
  const origin=before.rider.pos.clone()
  const y=(z)=>trail.ground.at(0,z)
  const z=origin.z+1.2
  const points=[[origin.x+3,y(z),z],[origin.x+45,y(z+400),z+400]]
  const leg=path=>new Skater(new Trail({...trail.run,points:path},new Way(path),trail.ground),
    atlas,0,'skis',false,()=>{})
  const next=leg(points)
  assert(next.connect(before))
  next.startGliding(before.speed)
  near(next.rider.pos.distanceTo(origin),0)
  near(next.speed,before.speed)
  near(next.rider.roll,before.rider.roll)
  near(next.rider.forward.angleTo(before.rider.forward),0)
  assert(next.x>2)
  const last=origin.clone()
  for (let i=0;i<170;i++) {
    next.step(dt,neutral)
    assert(next.rider.pos.distanceTo(last)<.33)
    last.copy(next.rider.pos)
  }
  assert.equal(next.falls,0)
  assert.equal(leg(points.slice().reverse()).connect(before),false)
})

test('sessions issue exactly one finish record, and never label a mid-route start as a full run',()=>{
  const traffic={riders:[],guests:[],carriers:[],advance(){}}
  const records=[]
  const listeners={cue(){},open(){},record:r=>records.push(r),finish(){}}
  const prefs={mode:'play',resort:'yunding',route:'1A',at:.993,gear:'skis',suit:'#1478ec',plan:[],cruise:false,chair:false}
  const session=new Session({atlas:yunding,field:{at:(_x,_z,y)=>y}},net,traffic,prefs,listeners)
  session.record()
  assert.equal(records.length,0)
  session.start()
  for (let i=0;i<2400;i++) session.step(dt,forward)
  assert(session.finished)
  session.record()
  assert.equal(records.length,1)
  assert(records[0].distance>10)
  assert.equal(records[0].complete,false)
  assert.equal(records[0].suit,'#1478ec')
})

test('a mid-route plan can finish and carry on from the endpoint only once',()=>{
  const traffic={riders:[],guests:[],carriers:[],advance(){}}
  const records=[],moves=[]
  const listeners={cue(){},open:continuous=>moves.push(continuous),record:r=>records.push(r),finish(){}}
  const prefs={mode:'play',resort:'yunding',route:'1A',at:0,gear:'skis',suit:'#1478ec',
    plan:[{key:'1A',start:.14,end:.15}],cruise:true,chair:false}
  const session=new Session({atlas:yunding,field:{at:(_x,_z,y)=>y}},net,traffic,prefs,listeners)
  assert.equal(session.onward,undefined)
  session.start()
  for (let i=0;i<1050;i++) session.step(dt,forward)
  assert(session.finished)
  assert.equal(records.length,1)
  const edge=session.onward
  assert.equal(edge.to,'1A')
  const old=session.guest.pos.clone(),speed=session.speed
  session.transfer(edge)
  assert.deepEqual(moves,[true])
  assert.equal(records.length,1)
  assert.equal(session.finished,false)
  assert.equal(session.guide.count,0)
  assert.equal(session.onward,undefined)
  near(session.progress,edge.at)
  near(session.speed,speed)
  assert(old.distanceTo(session.guest.pos)<.15)
  for (let i=0;i<100;i++) session.step(dt,neutral)
  assert(session.progress>edge.at)
  session.record()
  assert.deepEqual(records.map(r=>r.complete),[false,false])
})

test('the only chair can be boarded even when its starting seat is on the return line',()=>{
  const line=yunding.lifts.find(l=>l.type==='mixed')
  const path=new Way(line.loop,true)
  const cabin=new Carrier(line,path,0), chair=new Carrier(line,path,1)
  chair.progress=.83
  chair.advance(0)
  const traffic={carriers:[cabin,chair],guests:[cabin,chair],riders:[],
    follow:Traffic.prototype.follow,seek:Traffic.prototype.seek}
  const prefs={mode:'play',resort:'yunding',route:'L'+line.id,at:.48,gear:'board',suit:'#f46332',plan:[],cruise:false,chair:true}
  const session=new Session({atlas:yunding,field:{}},net,traffic,prefs,{})
  assert.equal(session.lift,chair)
  near(session.lift.fraction,.48)
  session.board(false)
  assert.equal(session.lift,cabin)
  near(session.lift.fraction,.48)
})

test('the chase camera clears only the obstructing support, restoring its transform after passing',()=>{
  const scene=new Scene()
  const blocks=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),2)
  blocks.name='Ropeway_Structures'
  const initial=new Matrix4().makeScale(2,3,2).setPosition(0,1.5,4)
  blocks.setMatrixAt(0,initial)
  blocks.setMatrixAt(1,new Matrix4().makeTranslation(20,0,0))
  scene.add(blocks)
  const clearance=new Clearance(scene), camera=new PerspectiveCamera()
  camera.position.set(0,2,8)
  const rider={pos:new Vector3(0,0,0)}
  const m=new Matrix4()
  clearance.update(camera,rider)
  blocks.getMatrixAt(0,m)
  assert(m.elements[13]<-50)
  blocks.getMatrixAt(1,m)
  assert.equal(m.elements[12],20)
  camera.position.set(0,2,1)
  clearance.update(camera,rider)
  blocks.getMatrixAt(0,m)
  assert.deepEqual(m.elements,initial.elements)
})

test('every demonstration crosses both sides without leaving the piste and hands over to braking',()=>{
  let leaf=0,extreme=0
  for (const style of ['carve','short','leaf','race','extreme','parallel']) {
    const board=['carve','leaf','extreme'].includes(style)
    const {skier:s}=fixture({gear:board?'board':'skis'})
    let low=0,high=0
    for(let i=0;i<1800;i++) {
      s.step(dt,s.cruise(style))
      low=Math.min(low,s.x)
      high=Math.max(high,s.x)
      if (style==='extreme') extreme=Math.max(extreme,Math.abs(s.rider.roll))
      if (style==='leaf') leaf=Math.max(leaf,Math.abs(s.rider.direction.x))
    }
    assert(s.s>70,style)
    assert(low<-.75 && high>.75,style)
    assert.equal(s.falls,0,style)
    coast(s,3,brake)
    assert.equal(s.speed,0)
  }
  assert(leaf>.9)
  assert(extreme>.9)
})

test('a stopped rider can push off on a sustained uphill transition',()=>{
  const {skier:s}=fixture({gradient:-.32})
  coast(s,1.6,brake)
  assert.equal(s.speed,0)
  coast(s,5,neutral)
  assert(s.speed>2.4 && s.s>10)
  coast(s,2,brake)
  assert.equal(s.speed,0)
})

test('each valid starting metre in the terrain park leaves a safe flag interval',()=>{
  const run=yunding.routes.find(r=>r.id==='SS')
  const trail=new Trail(run,net.paths.get(run.id),{at:(_x,_z,y)=>y})
  const jumps=yunding.jumps.filter(j=>j.route===run.id)
  for(let first=0;first<=trail.length-500;first++) {
    const s=new Slalom(trail,first/trail.length,jumps)
    assert.equal(s.gates.length,8)
    for(const [i,g] of s.gates.entries()){
      if (i) assert(g.s-s.gates[i-1].s>=33)
      for(const ramp of jumps) assert(g.d<=ramp.d-10+1e-7 || g.d>=ramp.d+ramp.landing+15-1e-7)
    }
  }
})

test('halfpipe cruise chains six hits and manual steering can choose a wall trick',()=>{
  const run=yunding.routes.find(r=>r.id==='HP')
  const trail=new Trail(run,net.paths.get(run.id),{at:(_x,_z,y)=>y})
  const notes=[]
  const pipe=new Skater(trail,yunding,0,'board',false,(s,c)=>notes.push([s,c]))
  pipe.startGliding()
  let max=0
  for(let i=0;i<3600&&!pipe.done;i++){
    pipe.step(dt,pipe.cruise())
    max=Math.max(max,pipe.rider.air)
    near(pipe.rider.direction.length(),1)
    near(pipe.rider.normal.length(),1)
  }
  assert.equal(pipe.done,true)
  assert.equal(pipe.pipe.count,6)
  assert.equal(pipe.tricks,6)
  assert.equal(pipe.falls,0)
  assert(max>3.75 && max<3.84)
  assert.deepEqual(notes.filter(n=>n[1]==='jump').map(n=>n[0]),['转体 360°','抓板','后空翻','转体 360°','抓板','后空翻'])
  const manual=new Skater(trail,yunding,.18,'skis',false,()=>{})
  manual.startGliding(12.5)
  for(let i=0;i<100 && !manual.pipe.active;i++) manual.step(dt,right)
  assert(manual.pipe.active)
  assert(manual.jump('flip',neutral))
  let inverted=false
  for(let i=0;i<500&&manual.pipe.active;i++){
    manual.step(dt,neutral)
    if (Math.cos(manual.rider.flip)<-.95) inverted=true
  }
  assert(inverted)
  assert.equal(manual.tricks,1)
  assert.equal(manual.falls,0)
  coast(manual,3,brake)
  assert.equal(manual.speed,0)
})

test('both articulated outfits have indexed, weighted geometry and finite joint transforms',async()=>{
  const {buildSuit}=await import('../src/ride/kit.ts')
  const {poseSuit}=await import('../src/ride/rig.ts')
  const {Joint}=await import('../src/ride/pattern.ts')
  for(const [board,hair] of [[false,false],[true,false],[true,true],[false,true]]){
    const {geometry:g,eye}=buildSuit(board,hair)
    const a=g.attributes
    assert(a.position.count>8000 && g.index.count<62000)
    assert(eye>4000 && eye<g.index.count)
    assert.equal(a.position.count,a.skinIndex.count)
    assert.equal(a.skinIndex.array.includes(Joint.Ponytail),hair)
    for(let i=0;i<a.position.count;i++){
      assert(a.skinIndex.getX(i)<Joint.count)
      assert.equal(a.skinWeight.getX(i),1)
      assert(Number.isFinite(a.normal.getX(i)+a.normal.getY(i)+a.normal.getZ(i)))
    }
    const {skier:s}=fixture({gear:board?'board':'skis'})
    const pose=Array.from({length:Joint.count},()=>new Matrix4())
    s.jump('grab',neutral)
    for(let i=0;i<120;i++){
      s.step(dt,neutral)
      poseSuit(pose,s.rider,s.form,false)
      for (const m of pose) assert(m.elements.every(Number.isFinite))
      const foot=new Vector3().setFromMatrixPosition(pose[Joint.BootL])
      const head=new Vector3().setFromMatrixPosition(pose[Joint.Head])
      assert(foot.distanceTo(head)>.63&&foot.distanceTo(head)<1.64)
    }
    g.dispose()
  }
})

test('a parked piste and chair line rejoin the same global clock as continuous simulation',async()=>{
  const {RideTraffic}=await import('../src/ride/fleet.ts')
  const {skier,atlas}=fixture({gradient:.17})
  const shift=([x,y,z])=>[x+8000,y,z]
  atlas.routes.push({...atlas.routes[0],id:'BB',points:atlas.routes[0].points.map(shift)})
  const lift=yunding.lifts[0]
  atlas.lifts.push({...lift,loop:lift.loop.map(shift)})
  const world={scene:new Scene(),field:skier.trail.ground,atlas}
  const original=globalThis.document
  globalThis.document={createElement(){return {getContext(){return {
    createRadialGradient(){return {addColorStop(){}}},fillRect(){},
  }}}}}
  let traffic
  try {traffic=new RideTraffic(world)}
  finally {if (original) globalThis.document=original;else delete globalThis.document}
  const outside=traffic.riders.filter(r=>r.name==='BB')
  const track=new Way(atlas.routes[1].points)
  const other=new Rider(atlas.routes[1],track,0,outside.length,world.field,atlas)
  const cabin=new Carrier(atlas.lifts[0],new Way(atlas.lifts[0].loop,true),0)
  const run=outside[0]
  traffic.hero=skier.rider
  traffic.focus(false)
  assert(!traffic.guests.includes(run))
  assert(!traffic.guests.includes(traffic.carriers[0]))
  for(let i=0;i<2763;i++){
    traffic.advance(dt)
    other.advance(dt)
    cabin.advance(dt)
    if (i%3===0) traffic.flush()
  }
  traffic.flush()
  skier.rider.pos.copy(other.pos)
  traffic.focus(false)
  assert(traffic.guests.includes(run))
  assert(traffic.guests.includes(traffic.carriers[0]))
  near(run.progress,other.progress,1e-7)
  near(run.pos.distanceTo(other.pos),0,1e-6)
  near(traffic.carriers[0].progress,cabin.progress,1e-7)
  traffic.focus(true)
  assert(!traffic.guests.includes(run))
  assert(traffic.guests.includes(traffic.carriers[0]))
})
