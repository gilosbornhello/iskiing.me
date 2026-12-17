/**
 * Offline camera and carving marks. No extra terrain work on a phone.
 * Use both meshes. A cut must finish before the rider wraps to the summit.
 * Rebuild with node --import tsx atelier/starts.mjs after updating stories.
 */
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
import {modelIds} from '../src/data/series.ts'
import {editorial} from './editorial.mjs'
import {stories} from '../src/data/stories.ts'
import {prepareExhibit} from '../src/global/exhibit.ts'
import {Way} from '../src/scene/field.ts'
import {Rider,riderCount} from '../src/scene/motion.ts'
import {exhibitAreas,load} from '../qa/global-harness.mjs'

// Model metres and the actual traffic clock, sampled at most four metres apart.
// Check both the mapped path and the snow mesh followed by the rider.
function profile({board,field},key){
  const run=board.runs.find(r=>r.id===key)
  const path=new Way(run.points)
  const n=riderCount(run,path)
  const riders=Array.from({length:n},(_,i)=>new Rider(run,path,i,n,field,board.atlas))
  const count=Math.ceil(path.length/4)
  const h=[],f=[],t=[]
  for(let i=0;i<=count;i++){
    const p=path.get(path.length*i/count)
    h.push(p.y)
    f.push(field.at(p.x,p.z,p.y))
    t.push(riders[0].timeAt(i/count))
  }
  return {length:path.length,h,f,t,riders}
}

const fraction=n=>Number(n.toFixed(5))

function heightSpan({h,f,length,t},at,seconds){
  const size=h.length-1, from=Math.round(at*size)
  if(from===size)return {climb:0,grade:0,peak:0,left:0}
  const end=seconds?size:Math.min(size,from+Math.ceil(160*size/length))
  let k=from,climb=0,peak=0
  for(const y of [h,f]){
    let low=y[from]
    for(k=from+1;k<end && (!seconds || t[k]-t[from]<seconds);k++){
      low=Math.min(low,y[k])
      climb=Math.max(climb,y[k]-low)
      peak=Math.max(peak,y[k-1]-y[k])
    }
    climb=Math.max(climb,y[k]-low)
  }
  const distance=length*(k-from)/size
  const grade=Math.min(f[from]-f[k],h[from]-h[k])/Math.max(distance,1)
  return {climb,grade,peak:peak/(length/size),left:t[size]-t[from]}
}

function measure(paths,at,seconds=0){
  const pair=paths.map(p=>heightSpan(p,at,seconds))
  return {
    rise:Math.max(...pair.map(p=>p.climb)),
    pitch:Math.max(...pair.map(p=>p.peak)),
    slope:Math.min(...pair.map(p=>p.grade)),
    remaining:Math.min(...pair.map(p=>p.left)),
  }
}

// Maximum uphill excursion remaining at each point, computed in one pass.
function tail({h,f}){
  const result=new Float64Array(h.length)
  for(const y of [h,f]){
    let high=-Infinity,up=0
    for(let j=h.length-1;j>=0;j--){
      high=Math.max(high,y[j])
      up=Math.max(up,high-y[j])
      result[j]=Math.max(result[j],up)
    }
  }
  return result
}

function opening(lines,keys){
  let best
  for(const [i,key] of [...new Set(keys)].entries()){
    const paths=lines[key],rises=paths.map(tail)
    const length=paths[0].length
    const span=Math.min(length,240)
    for(let d=0;d<=length-span;d+=8){
      const at=fraction(d/length)
      const {rise,slope,pitch}=measure(paths,at)
      const later=Math.max(...rises.map(values=>values[Math.round((values.length-1)*at)]))
      // Preserve clean original launches. Otherwise favor a continuous descent,
      // moderate pitch, long remaining run and proximity to the authored start.
      if(!i&&!d&&rise<=.12&&slope>=.06&&pitch<=.72&&later<=1.1)return {key,at,rise,slope}
      const cost=rise*50+Math.max(0,.055-slope)*500+
        Math.max(0,later-.4)*7+Math.max(0,pitch-.66)*8+
        Math.abs(slope-.21)*3+at*3+(i?1.6+i*.06:0)+Math.max(0,720-(length-d))*.004
      if(!best||cost<best.cost)best={key,at,cost,rise,slope}
    }
  }
  return best
}

// Traffic.follow may pick any rider sharing this trail. Include the lateral
// movement of every turn phase, particularly on a traverse or near a ridge.
function screen(paths,option){
  let drop=Infinity,climb=0,spare=Infinity
  const {at,seconds}=option
  for(const {riders} of paths)for(const rider of riders){
    rider.progress=Math.max(at,.0001)
    rider.pose()
    const start=rider.pos.y
    const left=rider.timeAt(1)-rider.timeAt(rider.progress)-seconds
    spare=Math.min(spare,left)
    let low=start
    for(let frame=0;frame<seconds*5;frame++){
      rider.shift(.2)
      low=Math.min(low,rider.pos.y)
      climb=Math.max(climb,rider.pos.y-low)
    }
    drop=Math.min(drop,start-rider.pos.y)
  }
  return {drop,climb,spare}
}

function selectShot(paths,{at:original,duration}){
  const grade=(at,seconds)=>{
    const m=measure(paths,at,seconds)
    const cost=m.rise*19+Math.max(0,.035-m.slope)*210+Math.max(0,m.pitch-.83)*6+
      Math.abs(at-original)*1.25+(duration-seconds)*.25
    return {at,seconds,cost,...m}
  }
  const baseline=grade(original,duration)
  if(baseline.remaining>=duration+.25 && baseline.rise<=.4&&baseline.slope>.026&&baseline.pitch<.98){
    const check=screen(paths,baseline)
    if(check.drop>=1.4&&check.climb<1&&check.spare>.16)return baseline
  }
  // First order candidates by centreline quality. Stop the more expensive
  // rider check once no remaining candidate can improve the current cost.
  const candidates=[]
  const len=paths[0].length
  for(let d=0;d<len;d+=6){
    const at=fraction(d/len)
    for(let s=duration;s>=Math.min(5,duration);s--){
      const option=grade(at,s)
      if(option.remaining>=s+.25&&option.rise<=.5&&option.slope>.02)candidates.push(option)
    }
  }
  let best
  for(const option of candidates.sort((a,b)=>a.cost-b.cost)){
    if(best&&best.cost<=option.cost)break
    const {drop,climb,spare}=screen(paths,option)
    if(drop<=0||spare<.16)continue
    const cost=option.cost+Math.max(0,climb-.55)*6+Math.max(0,1.55-drop)*6
    if(!best||cost<best.cost)best={...option,cost}
  }
  return best
}

const launches={},cuts={}
for(const id of modelIds){
  const area=exhibitAreas.find(x=>x.id===id)
  const models=[true,false].map(touch=>load(area,touch))
  const {board,resort}=models[0]
  const show=prepareExhibit(resort,board.atlas,{}).show
  const keys=stories[id].paths
  const lines=Object.fromEntries([...new Set(keys)].map(key=>[key,models.map(m=>profile(m,key))]))
  const pick=editorial[id]?.carve
  if(pick)assert(keys.includes(pick[0])&&pick[1]>=0&&pick[1]<1,id+' invalid carving override')
  const chosen=pick?{key:pick[0],at:pick[1],...measure(lines[pick[0]],pick[1])}:opening(lines,keys)
  assert(chosen.slope>.04 && chosen.rise<.25,id+' carving launch')
  if(chosen.key!==keys[0]||chosen.at)launches[id]=[chosen.key,chosen.at]
  for(const [i,shot] of show.entries()){
    if(!shot.path||shot.path.startsWith('L'))continue
    const cut=selectShot(lines[shot.path],shot)
    assert(cut && cut.slope>0&&cut.rise<=.5&&cut.remaining>cut.seconds,id+' shot '+(i+1))
    if(cut.at!==shot.at||cut.seconds!==shot.duration){
      (cuts[id]??={})[i+1]=[cut.at,cut.seconds]
    }
  }
  for(const {field} of models)field.geometry.dispose()
}

// The gallery and the renderer are loaded separately. Keeping their constants
// separate prevents a shared module request on both cold-start paths.
const table=rows=>'{\n'+Object.entries(rows).map(([id,row])=>'  '+JSON.stringify(id)+':'+JSON.stringify(row)).join(',\n')+'\n}\n'
const header='// Generated by atelier/starts.mjs. Only exceptions to the authored openings.\n'
writeFileSync('src/data/starts.generated.ts',header+
  'export const launches:Record<string,[route:string,at:number]>='+table(launches))
writeFileSync('src/data/cuts.generated.ts',header+
  'export const cuts:Record<string,Record<number,[at:number,seconds:number]>>='+table(cuts))
console.log(Object.keys(launches).length,'carving starts,',Object.values(cuts).reduce((n,c)=>n+Object.keys(c).length,0),'cut adjustments')
