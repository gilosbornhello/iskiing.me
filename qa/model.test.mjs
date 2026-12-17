import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { Matrix4, Vector3, Sphere, InstancedMesh, Mesh, Raycaster, DoubleSide, MeshBasicMaterial, PerspectiveCamera } from 'three'
import { atlas, field, geometry, meshes, snow, skiers, base } from '../atelier/site.mjs'
import { isPublic, publicItems, itemKey, resort, findResort } from '../src/data/resorts.ts'
import { Way, loop } from '../src/scene/field.ts'
import { matching, lineupFrom, stepThrough, storeOrder } from '../src/data/lineup.ts'
import { RoutePlan, pathOf } from '../src/scene/plan.ts'
import { Carrier } from '../src/scene/motion.ts'
import { ContactSound, sheaveResponse } from '../src/scene/sound.ts'
import { PipeSample } from '../src/scene/pipe.ts'
import { stance } from '../src/scene/pose.ts'
import { Traffic, guestBounds } from '../src/scene/traffic.ts'
import { publishInstances } from '../src/scene/instances.ts'
import { Targets } from '../src/scene/targets.ts'
import { sheet, width as sheetWidth, height as sheetHeight } from '../src/scene/sheet.ts'

const close=(a,b,epsilon=.00001)=>assert.ok(Math.abs(a-b)<epsilon,`${a} and ${b} differ by ${Math.abs(a-b)}`)
const byId=id=>atlas.routes.find(r=>r.id===id)
const poses=run=>skiers(run)
const ropes=lift=>{const p=new Way(lift.loop,true);return Array.from({length:lift.count},(_,i)=>new Carrier(lift,p,i))}

test('registry, catalogue, difficulty and provenance are consistent',async()=>{
  const survey=JSON.parse(await readFile(base+'survey.json','utf8'))
  assert.equal(atlas.version,1)
  assert.equal(Object.keys(survey.ways).length,71)
  const known=atlas.routes.filter(isPublic)
  assert.equal(known.length,32)
  assert.deepEqual(['easy','intermediate','advanced'].map(k=>known.filter(r=>r.level===k).length),[3,16,13])
  assert.deepEqual(known.filter(r=>r.source==='estimated').map(r=>r.id),['1G','6O'])
  assert.deepEqual(known.filter(r=>r.source==='partial').map(r=>r.id),['6K','6L'])
  assert.equal(known.filter(r=>r.osm.length).length,30)
  assert.deepEqual(atlas.routes.filter(r=>r.level==='park').map(r=>r.id),['HP','SS','AE','MO','SX','SBX','PGS'])
  assert.deepEqual(atlas.lifts.map(l=>l.id),['1','3','5','6','22','T'])
  const keys=new Set(publicItems(atlas).map(itemKey))
  assert.equal(keys.size,45)
  assert.equal(findResort('yunding'),resort)
  assert.equal(findResort('../../'),resort)
  assert.equal(resort.tour.length,8)
  assert.equal(resort.show.length,18)
  assert.deepEqual(resort.counts,[32,5,6])
  for(const shot of [...resort.tour,...resort.show]){
    if(shot.path)assert(keys.has(shot.path))
    if(shot.point)assert(shot.point.length===3&&shot.radius>0)
    assert(shot.duration>0)
  }
  for(const w of [...atlas.routes.flatMap(r=>r.osm),...atlas.lifts.map(l=>l.osm)])assert(survey.ways[w])
  for(const r of atlas.routes){
    assert(r.points.length>8&&r.points.every(v=>v.length===3&&v.every(Number.isFinite)),r.id)
    close(r.modelLength,new Way(r.points,true).length,.61)
    assert(r.top>r.bottom,r.id)
    assert(r.timing.start.length===poses(r).length)
    assert(r.timing.start.every(t=>t>0&&t<1))
    if(r.source!=='survey')assert(r.note)
  }
})

test('decoded Blender scene preserves millimetre scale, surface topology and kit sizes',()=>{
  const b=snow.boundingBox
  close(b.max.y-b.min.y,480.52,.2)
  const miniature=geometry(meshes.get('Snowfield'),1)
  close(miniature.boundingBox.max.x-miniature.boundingBox.min.x,3.5075,.001)
  assert(snow.index.count/3>180000)
  for(const name of ['Legs0','Upper0','BoardUpper','BoardLegs','Gondola','Six','Chair','Bubble','CabinInside','SixInside','BubbleInside','ChairInside','Tree0','Hinterland'])
    assert(meshes.has(name),name)
  close(geometry(meshes.get('Upper0'),1).boundingBox.max.y,.00164,.0001)
  close(geometry(meshes.get('Gondola'),1).boundingBox.min.y,-.003185,.00001)
  assert.equal(atlas.lamps.length,176)
  assert.equal(atlas.carpets.length,3)
})

test('both strands stay over snow and close exactly through the terminals',()=>{
  const cars=atlas.lifts.flatMap(ropes)
  assert.equal(cars.length,334)
  assert.equal(cars.filter(c=>c.cabin).length,41)
  for(const lift of atlas.lifts){
    const path=new Way(lift.loop,true)
    assert.deepEqual(lift.loop[0],lift.loop.at(-1))
    close(path.distances[lift.upSamples-1],path.length*lift.upEnd,.01)
    for(let d=0;d<path.length;d+=.45){
      const p=path.get(d)
      const h=field.at(p.x,p.z)
      const end=Math.min(d,path.length-d,Math.abs(d-path.length*lift.upEnd))
      assert(h>0&&p.y-h>(end>100?13.25:3.42),lift.id+' at '+d)
    }
    const g=new Carrier(lift,path,0)
    const start=g.pos.clone()
    g.advance(2.00000001*path.length/g.speed)
    assert.equal(g.lap,2)
    assert(g.pos.distanceTo(start)<.0001)
    assert(Math.abs(g.direction.y)<1e-8)
  }
})

test('halfpipe cross section and six alternating flights match the model',()=>{
  const pipe=new PipeSample(),plan=atlas.pipePlan
  const axis=new Way(byId('HP').points)
  close(plan/Math.cos(Math.PI/10),220,.01)
  const a=axis.get(140).sub(axis.get(5)).setY(0).normalize()
  for(let d=44;d<222;d+=15){
    const v=axis.get(d)
    for(const offset of [-11,11]){
      const wall=field.at(v.x+a.z*offset,v.z-a.x*offset)
      close(wall-field.at(v.x,v.z),7.2,.245)
    }
  }
  let air=false,high=0
  const signs=[]
  for(let d=0;d<axis.length;d+=.016){
    pipe.sample(d,plan)
    if(pipe.air>0){
      if(!air)signs.push(Math.sign(pipe.offset))
      close(pipe.height,7.2)
      high=Math.max(high,pipe.air)
    }
    air=pipe.air>0
  }
  assert.deepEqual(signs,[1,-1,1,-1,1,-1])
  close(high,8.65**2/(2*9.81),.005)
})

test('every jump has takeoff, gravitational flight, landing and valid joints',()=>{
  const legs=new Matrix4(),body=new Matrix4()
  assert.equal(atlas.jumps.length,6)
  for(const j of atlas.jumps){
    const r=poses(byId(j.route))[0]
    function point(f) {
      r.progress=(j.d+f*j.landing)/r.distance
      r.pose()
      stance(r,1,legs,body)
      close(legs.determinant(),1)
      close(body.determinant(),1)
      return r.pos.y
    }
    const y0=point(0)
    close(r.air,0)
    const y1=point(1)
    close(r.air,0)
    const time=j.landing/(j.vx??r.maxSpeed)
    for(const f of [.18,.36,.5,.77]){
      const height=point(f)
      assert(r.air>0,j.route+' at '+j.d)
      close(height,y0+(y1-y0)*f+4.905*time*time*f*(1-f),.003)
    }
  }
})

test('all riders follow the same clock at different update rates',()=>{
  const guests=atlas.routes.flatMap(poses)
  assert.equal(guests.length,199)
  for(const r of guests){
    const t=r.timeAt(1),position=r.pos.clone()
    const phase=r.progress
    if(!['HP','AE','MO'].includes(r.name))close(1200/t,Math.round(1200/t))
    r.advance(t)
    assert.equal(r.lap,1)
    assert(r.pos.distanceTo(position)<.00001)
    const d=2.43
    r.advance(d)
    const after=r.pos.clone()
    r.progress=phase
    r.pose()
    for(let step=0;step<162;step++)r.advance(d/162)
    assert(r.pos.distanceTo(after)<.00001,r.name)
    assert(r.normal.length()>.999)
    assert(r.forward.distanceTo(new Vector3())>.995)
  }
})

test('camera scrubbing keeps the crossing schedule and cable spacing intact',()=>{
  const riders=atlas.routes.flatMap(poses),carriers=atlas.lifts.flatMap(ropes)
  const stub={riders,carriers,hero:riders.find(r=>r.name==='1A')}
  const target=stub.hero
  const previous=riders.map(r=>r.timeAt(r.progress))
  const dt=target.timeAt(.772)-target.timeAt(target.progress)
  Traffic.prototype.seek.call(stub,.772)
  close(target.progress,.772)
  for(const [i,r] of riders.entries()){
    const duration=r.timeAt(1)
    close(loop((previous[i]+dt)/duration)*duration,r.timeAt(r.progress))
  }
  stub.hero=carriers[10]
  Traffic.prototype.seek.call(stub,.921)
  close(stub.hero.fraction,.921)
  for(let i=1;i<82;i++)close(loop(carriers[i].progress-carriers[i-1].progress),1/82)
  assert.equal(carriers[82].progress,0)
})

test('cross branches diverge and rejoin while both PGS lanes turn at the flags',()=>{
  const sx=byId('SX'),sbx=byId('SBX'),pgs=byId('PGS')
  assert.equal(atlas.routes.filter(r=>r.level==='park'&&!r.variantOf).length,6)
  assert.equal(sbx.variantOf,sx.id)
  assert.deepEqual([sx.length,sbx.length,pgs.length],[1240,1310,583])
  for(const r of [sx,sbx,pgs])assert(Math.abs(1-r.modelLength/r.length)<.03)
  for(const r of [sx,sbx]){
    const four=poses(r)
    assert.equal(four.length,4)
    assert.equal(new Set(four.map(p=>p.upperAsset)).size,4)
    assert(four.every(p=>p.cross&&p.board===(r===sbx)))
  }
  const [a,b]=[sx,sbx].map(r=>new Way(r.points))
  for(const t of [0,1])assert(a.get(t*a.length).distanceTo(b.get(t*b.length))<42)
  assert(a.get(.39*a.length).distanceTo(b.get(.39*b.length))>120)
  const {first,last,count,lane,offset}=pgs.gates
  assert.equal(count-2,26)
  for(const rider of poses(pgs)){
    const axis=rider.path.get(rider.distance).sub(rider.path.get(0))
    const across=new Vector3(axis.z,0,-axis.x).normalize()
    const side=rider.line<0?1:-1
    for(let i=0;i<count;i++){
      rider.progress=first+(last-first)*i/(count-1)
      rider.pose()
      const pole=side*lane+(i%2?-offset:offset)
      const lateral=rider.pos.clone().sub(rider.path.get(rider.progress*rider.distance)).dot(across)
      close(lateral-pole,i%2?-1.65:1.65,.01)
    }
  }
})


test('7A has four distinct kickers, a 27 degree in-run and a 37 degree landing',()=>{
  const r=poses(byId('AE'))[0]
  assert.equal(r.upperAsset,'AerialUpper')
  const j=r.jumpList[0]
  const axis=r.path.get(r.distance).sub(r.path.get(0))
  const across=new Vector3(axis.z,0,-axis.x).normalize()
  const active=atlas.kickers[0]
  const height=(d,b=active[1])=>{
    const p=r.path.get(d).addScaledVector(across,b-active[1])
    return field.at(p.x,p.z)
  }
  const knoll=j.d+active[2],flat=height(j.inRun+4)
  const gradient=(d,e)=>Math.atan2(height(d)-height(e),e-d)*180/Math.PI
  close(gradient(5,33),27,.21)
  close(gradient(knoll+1,knoll+22),37,.28)
  assert.deepEqual(atlas.kickers.map(k=>k[4]),[66,66,71,71])
  for(const [,lateral,dist,h] of atlas.kickers){
    close(height(knoll-dist,lateral)-flat,h,.065)
    close(height(knoll-dist+1,lateral),flat,.08)
  }
  const flight=j.landing/j.vx
  close(r.timeAt((j.d+j.landing)/r.distance)-r.timeAt(j.d/r.distance),flight,.001)
  const vy=(height(j.d+j.landing)-height(j.d))/flight+4.905*flight
  close(Math.atan2(vy,j.vx)*180/Math.PI,j.angleDeg,.18)
})


test('north-up route locator stays on the simulation clock across 45 items',async()=>{
  const data=await readFile(base+'locator.webp')
  assert.equal(data.subarray(8,12).toString(),'WEBP')
  const {west,north,width,height}=atlas.locator
  assert.ok(west<0&&north>0)
  for(const item of publicItems(atlas)){
    const map=new RoutePlan(item)
    const path=new Way(pathOf(item),'loop' in item)
    const p=new Vector3()
    close(map.end,path.length,.00005)
    assert.ok(map.length>=map.end-.001)
    let last=map.length+.1
    for(let n=0;n<=100;n++){
      const t=n/100
      path.get(t*path.length,p)
      assert(p.x<=north&&p.x>=north-height&&p.z>=west&&p.z<=west+width,itemKey(item))
      const [x,y]=map.project(p.toArray())
      assert(x>0&&x<RoutePlan.width&&y>0&&y<RoutePlan.height)
      close(map.locate(x,y),t,.001)
      const remaining=map.remaining(t)
      assert(remaining<last)
      last=remaining
    }
    close(last,0)
  }
  const ride=atlas.lifts.find(l=>l.id===resort.lift)
  const ski=byId(resort.hero)
  const a=new RoutePlan(ride,ski),b=new RoutePlan(ski,ride)
  close(a.x,b.x)
  close(a.y,b.y)
  close(a.scale,b.scale)
  close(a.length/ride.cabinSpeed,390.38,.05)
  for(const rider of poses(ski))close(rider.timeAt(1),200,.005)
  close(new RoutePlan(byId('3A')).end,poses(byId('3A'))[0].distance)
})

test('synth follows projected lift towers, mid-air silence and touch-downs',()=>{
  for(const [i,lift] of atlas.lifts.entries()) {
    assert.equal(lift.sheaves.length,[20,10,6,13,18,3][i])
    const path=new Way(lift.loop,true)
    const extent=path.length*lift.upEnd
    for(const s of lift.sheaves){
      assert(s>1&&s<extent-1)
      close(sheaveResponse(s+.31,lift.sheaves),1)
      close(sheaveResponse(s-3.12,lift.sheaves),0)
    }
  }
  const track=new ContactSound()
  for(const [id,expected] of Object.entries({SS:3,HP:6,AE:1,MO:2})){
    const r=poses(byId(id))[0]
    r.progress=0
    r.pose()
    let last=0,land=0,air=0
    const n=Math.floor(r.timeAt(1)*60)
    for(let i=0;i<=n;i++){
      track.sample(r,1/60)
      if(r.air>.15){
        air++
        close(track.edge,0)
      }
      if(track.landing>last+.1)land++
      last=track.landing
      r.advance(1/60)
    }
    assert(air>80)
    assert.equal(land,expected,id)
  }
  track.sample(null,.03)
  for(const key of ['edge','speed','landing','drive','pulley','pan'])close(track[key],0)
})

test('mixed rope switches cabin and chair without losing station progress',()=>{
  const lift=atlas.lifts.find(l=>l.type==='mixed')
  const carriers=ropes(lift)
  const traffic={guests:carriers,carriers,seek:Traffic.prototype.seek}
  for(const t of [.0001,.42,.58,.9999]){
    for(const seat of [false,true,false]){
      const guest=Traffic.prototype.follow.call(traffic,lift,t,seat)
      close(guest.fraction,t)
      assert.equal(guest.cabin,!seat)
      for(let i=1;i<carriers.length;i++)close(loop(carriers[i].progress-carriers[i-1].progress),1/lift.count)
    }
  }
})

test('forward passenger sight line clears the opening on every public lift',()=>{
  const side=new MeshBasicMaterial({side:DoubleSide})
  const ray=new Raycaster(new Vector3(),new Vector3(),.083,2)
  let checks=0
  for(const line of atlas.lifts.filter(l=>l.id!=='T')){
    const targets=ropes(line)
    for(const g of targets.slice(0,line.type==='mixed'?2:1)){
      const name=g.cabin?'CabinInside':g.asset+'Inside'
      const shell=new Mesh(geometry(meshes.get(name)),side)
      const location=new Vector3(g.seatX,g.cabin?-1.88:-1.656,g.cabin?0:.122)
      for(let i=0;i<=300;i++){
        g.progress=line.upEnd*i/300
        g.advance(0)
        const angle=(g.cabin?.2:.324)-Math.asin(g.forward.y)*.61
        for(const roll of [-.013,.013]){
          shell.rotation.z=roll
          shell.updateMatrixWorld(true)
          ray.set(location,new Vector3(0,-Math.sin(angle),-Math.cos(angle)))
          assert.equal(ray.intersectObject(shell,false).length,0,line.id+' '+name+' at '+i)
          checks++
        }
      }
    }
  }
  assert.equal(checks,3612)
})

test('picking tracks the precise articulated guest and skips return chairs',()=>{
  const targets=new Targets()
  const camera=new PerspectiveCamera(45,1,.1,1200)
  camera.position.set(0,0,22)
  camera.updateMatrixWorld()
  const closeRider=poses(byId('HP'))[0],farRider=poses(byId('1A'))[0]
  const here=new Matrix4().makeTranslation(0,-.788,0)
  const there=new Matrix4().makeTranslation(0,-.788,-24)
  targets.skier(farRider,1,there,there)
  targets.skier(closeRider,1,here,here)
  const pick=(x=250,blocked=()=>false)=>targets.near(x,250,500,500,camera,4,blocked)
  assert.equal(pick(),closeRider)
  assert.equal(pick(250,([,,z])=>z> -15),farRider)
  assert.equal(pick(355),null)
  targets.clear()
  const [cabin,chair]=ropes(atlas.lifts[0])
  const seat=new Matrix4().makeTranslation(0,2.06,0)
  chair.progress=.83
  targets.seat(chair,1,seat)
  assert.equal(pick(),null)
  targets.seat(cabin,1,seat)
  assert.equal(pick(),cabin)
})

test('Printed map projects every model line, serves all references and keeps text and leaders apart',()=>{
  const {traces,unit}=sheet(atlas)
  const l=atlas.locator
  assert.equal(unit*500,125)
  assert.equal(traces.length,45)
  assert.deepEqual(traces.map(r=>r.key),publicItems(atlas).map(itemKey))
  for(const t of traces){
    const a=t.pin
    assert(a.x>a.w/2&&a.x+a.w/2<sheetWidth&&a.y>a.h/2&&a.y+a.h/2<sheetHeight)
    for(const [i,pt] of t.path.entries()){
      const [n,,east]=t.line.points[i]
      close(pt[0]/unit+l.west,east)
      close(l.north-pt[1]/unit,n)
    }
    for(const s of traces){
      if(t===s)continue
      const b=s.pin
      assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2+6||Math.abs(a.y-b.y)>=(a.h+b.h)/2+6,'Overlap '+t.key+' and '+s.key)
      assert(Math.abs(a.point[0]-b.x)>=b.w/2+9||Math.abs(a.point[1]-b.y)>=b.h/2+9,'Leader '+t.key+' and '+s.key)
    }
  }
})


test('Playback follows the index order, deduplicates custom links and cycles at both ends',()=>{
  const items=publicItems(atlas)
  const parse=s=>lineupFrom(items,new URLSearchParams(s))
  const all=parse('')
  assert.equal(all.order.length,45)
  assert.equal(new Set(all.order).size,45)
  assert.deepEqual(all.order.slice(0,3),['3A','5A','22E'])
  assert.deepEqual(all.order.slice(-5),['L1','L3','L5','L6','L22'])
  assert.equal(stepThrough(all,-1).index,44)
  assert.equal(stepThrough(all,45).index,0)
  assert.equal(parse('level=intermediate').order.length,17)
  assert.deepEqual(parse('level=advanced&list=1A,6E,AE,XX').order,['6E'])
  assert.equal(parse('list=not-a-route,LT,7Z'),undefined)
  assert.deepEqual(parse('level=park&list=sbx,HP,AE,AE,xx&route=HP'),{order:['SBX','HP','AE'],index:1})
  assert.deepEqual(matching(items,'intermediate','田 旋花').map(itemKey),['1F'])
  for(const line of [all,parse('level=park'),parse('level=lift'),parse('list=L1,1A,HP,SS,PGS,L22,22D')]){
    line.index=2
    const q=new URLSearchParams()
    q.set('route',line.order[line.index])
    storeOrder(q,items,line)
    assert.deepEqual(parse(q.toString()),line)
  }
  const times=items.map(item=>'loop' in item?new Way(item.loop,true).length*item.upEnd/item.cabinSpeed:skiers(item)[0].timeAt(1))
  const total=times.reduce((sum,t)=>sum+t,0)
  close(total,4594.6,.1)
})


test('instance uploads contain only the live transforms after changing views',()=>{
  const group=new InstancedMesh(undefined,undefined,31)
  for(const n of [1,30,4,0,0,2,31,0,31,17]){
    publishInstances(group,n)
    assert.equal(group.visible,n>0)
    assert.equal(group.count,n)
    assert.deepEqual(group.instanceMatrix.updateRanges,n>0&&n<31?[{start:0,count:n*16}]:[])
  }
  group.dispose()
})

test('edge of view retains enlarged guests and the ground beneath the lifts',()=>{
  const bounds=new Map(),m=new Matrix4(),body=new Matrix4(),sphere=new Sphere()
  function box(name){
    if(!bounds.has(name)){
      const g=geometry(meshes.get(name))
      g.computeBoundingSphere()
      bounds.set(name,g.boundingSphere)
    }
    return bounds.get(name)
  }
  for(const run of atlas.routes){
    for(const r of poses(run)){
      const n=Math.ceil(r.distance/14)
      for(let i=0;i<=n;i++){
        r.progress=i/n
        r.pose()
        stance(r,10.3,m,body)
        for(const [name,xform] of [[r.lowerAsset,m],[r.upperAsset,body]]){
          sphere.copy(box(name)).applyMatrix4(xform)
          assert(sphere.center.distanceTo(r.pos)+sphere.radius<guestBounds.rider,run.id+' '+name)
        }
        assert(r.air+24<guestBounds.rider,run.id+' shadow')
      }
    }
  }
  for(const line of atlas.lifts){
    const chairs=ropes(line)
    for(const c of chairs){
      const s=box(c.asset)
      assert((s.center.length()+s.radius)*3.4<guestBounds.carrier,c.asset)
    }
    const c=chairs[0]
    for(let i=0;i<1200;i++){
      c.progress=i/1200
      c.advance(0)
      const height=c.pos.y-field.at(c.pos.x+7,c.pos.z-5)
      assert(Math.hypot(height,7,5)+20<guestBounds.carrier,line.id+' shadow '+height)
    }
  }
})

test('all 199 riders can change equipment in place and resume their original kit',()=>{
  let count=0
  const low=new Matrix4(),up=new Matrix4()
  for(const run of atlas.routes){
    for(const rider of skiers(run)){
      count++
      const original=[rider.lowerAsset,rider.upperAsset]
      const snapshot=()=>[rider.progress,rider.lap,rider.speed,rider.line,rider.suit,rider.phase,rider.air,...rider.pos.toArray()]
      for(const fraction of [0,.21,.53,.82,.992]){
        rider.progress=fraction
        rider.pose()
        const before=snapshot()
        const kits=new Set()
        for(const gear of ['skis','board','auto']){
          rider.equip(gear)
          assert.equal(rider.board,gear==='auto'?rider.defaultBoard:gear==='board')
          assert(meshes.has(rider.lowerAsset)&&meshes.has(rider.upperAsset))
          kits.add(rider.lowerAsset)
          stance(rider,1,low,up)
          assert([...low.elements,...up.elements].every(Number.isFinite))
          assert.deepEqual(snapshot(),before)
        }
        assert.equal(kits.size,2)
        assert.deepEqual([rider.lowerAsset,rider.upperAsset],original)
      }
    }
  }
  assert.equal(count,199)
})
