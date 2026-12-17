import type {Atlas, Resort, Vector} from '../data/resorts'

// A lens on an actual uphill line, not a boundary or a connectivity claim.
// Choose separated lift catchments. A compact mountain needs no extra control.
export function viewpoints(atlas:Atlas,primary:string,span:number[]):Resort['sectors']{
  const wide=Math.max(...span)
  if((atlas.routes.length<120 && wide<9600) || wide<3900)return
  const distance=(a:Vector,b:Vector)=>Math.hypot(a[0]-b[0],a[2]-b[2])
  const candidates=atlas.lifts.filter(l=>!l.surface && !l.flight && l.upSamples>1).map(l=>{
    const a=l.loop[0],b=l.loop[l.upSamples-1]
    const center=l.loop[Math.floor((l.upSamples-1)/2)]
    const length=distance(a,b)
    return {l,center,length,yaw:Math.atan2(a[0]-b[0],a[2]-b[2]),density:0,nearest:Infinity}
  }).filter(v=>v.length>380)
  if(candidates.length<2)return
  for(const c of candidates){
    for(const other of candidates)if(distance(c.center,other.center)<2100)c.density++
  }
  const score=(c:typeof candidates[number])=>Math.log2(c.density+2)*Math.min(1,c.length/1350)*Math.sqrt(Math.min(c.nearest,wide*.48))
  const chosen=[candidates.find(c=>c.l.id===primary)??candidates.reduce((a,b)=>score(a)>score(b)?a:b)]
  const gap=Math.min(3800,Math.max(1350,wide*.17))
  const limit=Math.min(10,Math.ceil(wide/2500)+1)
  while(chosen.length<limit){
    const last=chosen[chosen.length-1]
    let next:typeof last|undefined
    for(const c of candidates){
      c.nearest=Math.min(c.nearest,distance(last.center,c.center))
      if(c.nearest<gap)continue
      if(!next || score(c)>score(next))next=c
    }
    if(!next)break
    chosen.push(next)
  }
  if(chosen.length<2)return
  return chosen.map(({l,center,length,yaw})=>{
    const routes=atlas.routes.map(r=>({r,p:r.points[Math.floor(r.points.length*.5)]}))
      .map(({r,p})=>({r,p,d:distance(center,p)}))
      .filter(t=>t.d<2000&&t.r.length!>150)
      .sort((a,b)=>a.d-b.d)
    const landmarks:Resort['landmarks']=[{id:'L'+l.id,title:l.name,position:l.loop[0],icon:'cable'}]
    for(const {r,p} of routes){
      if(!r.name||/^未命名|^\*$/.test(r.name)||landmarks.some(m=>m.title===r.name||distance(m.position,p)<330))continue
      landmarks.push({id:r.id,title:r.name||r.id,position:p,icon:'flag'})
      if(landmarks.length>=6)break
    }
    return {title:l.name,center,length,yaw,landmarks}
  })
}
