/**
 * Compile and traverse the entire offline inventory in a single process.
 *   node --import tsx qa/global-all.mjs [id ...]
 * Optional GLOBAL_REPORT path receives the site-by-site diagnostics.
 */
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
import { areas, exhibitAreas, load, verifyBoard, verifyGrid } from './global-harness.mjs'
import { Way } from '../src/scene/field.ts'

const keys = process.argv.slice(2)
const tests = keys.length ? keys.map(id=>exhibitAreas.find(a=>a.id===id)) : areas
const results=[], failures=[]
const total = performance.now()
const quantile=(v,p)=>v[Math.min(v.length-1,Math.floor(p*v.length))]
function testSite(area) {
  const start=performance.now()
  const ctx=load(area, process.env.DESKTOP!=='1')
  const {slopes,board,field,resort}=ctx
  const loaded=performance.now()
  verifyBoard(ctx)
  const grid=verifyGrid(field)
  const errors=[]
  if(!area.indoor)for(const r of slopes)for(const [x,y,z] of r.points)errors.push(Math.abs(field.at(x,z)+field.datum-y))
  if(!errors.length)errors.push(0)
  errors.sort((a,b)=>a-b)
  let minClear=Infinity,badLift='',badRun='',maxGrade=0,heroGrade=0,heroMin=90,heroMax=-90
  let steeps=0,reverse=0,starts=0,samples=0,valid500=0
  for(const run of board.runs){
    const route=new Way(run.points)
    if(route.length>=500)valid500++
    const count=Math.ceil(route.length/20)
    let prev=route.get(0)
    for(let k=1;k<=count;k++){
      const p=route.get(route.length*k/count)
      const slope=Math.atan2(prev.y-p.y,Math.hypot(prev.x-p.x,prev.z-p.z))*180/Math.PI
      assert.ok(Number.isFinite(slope))
      if(Math.abs(slope)>maxGrade){maxGrade=Math.abs(slope);badRun=run.id}
      if(k===1&&slope< -6)starts++
      if(Math.abs(slope)>46)steeps++
      if(slope< -6)reverse++
      if(run.id===resort.hero){
        if(k===1)heroGrade=slope
        heroMin=Math.min(heroMin,slope)
        heroMax=Math.max(heroMax,slope)
      }
      samples++
      prev=p
    }
  }
  for(const l of board.lifts){
    if(l.surface)continue
    for(let j=1;j<l.loop.length;j++){
      const a=l.loop[j-1],b=l.loop[j]
      for(const t of [.25,.5,.75,1]){
        const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t
        const gap=y-field.at(x,z)-(l.gondola||l.type==='mixed'?3.19:2.85)
        assert.ok(Number.isFinite(gap))
        if(gap<minClear){minClear=gap;badLift=l.id}
      }
    }
  }
  return {
    id:area.id,vertices:grid.vertices,triangles:grid.triangles,steepest:grid.maxGradient,
    ms:loaded-start,runs:area.runs,lifts:area.lifts,samples,reverse,steeps,starts,valid500,
    med:quantile(errors,.5),p95:quantile(errors,.95),worst:errors.at(-1),
    badRun,maxGrade,hero:resort.hero,heroGrade,heroMin,heroMax,minClear,badLift,
  }
}
for(const area of tests){
  try {results.push(testSite(area))}
  catch(e){
    failures.push(area?.id)
    if(failures.length<9)console.error('FAILED',area?.id,e)
  }
  if(results.length&&results.length%500===0){
    console.log(results.length,'areas',((performance.now()-total)/1000).toFixed(1)+'s')
  }
}
const round=n=>Number(n.toFixed(2))
console.log('Verified',results.length,'areas in',round((performance.now()-total)/1000),'s')
console.log('Failed',failures.length,failures.slice(0,10))
for(const key of ['runs','lifts','valid500','samples','reverse','steeps','starts']){
  console.log(key,results.reduce((s,r)=>s+r[key],0))
}
for(const key of ['vertices','triangles','steepest','ms','med','p95','worst','maxGrade','heroGrade','heroMin','heroMax','minClear']){
  const ordered=results.filter(r=>Number.isFinite(r[key])).sort((a,b)=>a[key]-b[key])
  if(!ordered.length)continue
  console.log(key,'min/p50/p95/p99/max',...[0,.5,.95,.99,1].map(q=>round(quantile(ordered,q)[key])),'on',ordered[0].id,ordered.at(-1).id)
}
console.log('Runs >=500m at',results.filter(r=>r.valid500).length,'areas')
console.log('Hero starts uphill at',results.filter(r=>r.heroGrade< -6).length,'areas')
console.log('Insufficient passenger clearance at',results.filter(r=>r.minClear<.05).length,'areas')
if(process.env.GLOBAL_REPORT)writeFileSync(process.env.GLOBAL_REPORT,JSON.stringify(results))
if(failures.length)process.exitCode=1
