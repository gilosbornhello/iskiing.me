import type { Atlas, Chapter, Resort, Vector } from '../data/resorts'
import { china, circuits } from '../data/china'
import { mapExtent } from '../data/series'
import { getGlobal } from './site'

/** The small, explicitly authored collection can use every viewing mode in
 * the original miniature. Resolve references against this mountain only. */
export function prepareExhibit(model:Resort, atlas:Atlas) {
  const story=china[model.id], area=getGlobal(atlas)?.area
  if(!story || !area)throw Error('未收录的微缩雪场')
  const runs=story.paths.map(id=>{
    const route=atlas.routes.find(r=>r.id===id)
    if(!route)throw Error(model.id+' 缺少雪道 '+id)
    return route
  })
  const lifts=story.lifts.map(id=>{
    const lift=atlas.lifts.find(l=>l.id===id)
    if(!lift)throw Error(model.id+' 缺少上山线 '+id)
    return lift
  })
  const [up]=lifts
  const [hero,lift]=circuits[model.id]
  const span=[0,0]
  for(const run of atlas.routes)for(const [x,,z] of run.points) {
    span[0]=Math.max(span[0],Math.abs(x)*2)
    span[1]=Math.max(span[1],Math.abs(z)*2)
  }
  for(const lift of atlas.lifts)for(const [x,,z] of lift.loop){
    span[0]=Math.max(span[0],Math.abs(x)*2)
    span[1]=Math.max(span[1],Math.abs(z)*2)
  }
  atlas.locator=mapExtent(span)
  const shot=(i:number,at:number,detail:string,eye=false,time:Chapter['time']='day',duration=12):Chapter=>{
    const r=runs[i]
    return {title:r.name,path:r.id,detail,eye,time,at:Math.min(at,Math.max(.04,1-duration*16/r.length!)),duration}
  }
  const cable=(i:number,at:number,detail:string,time:Chapter['time']='day',eye=false):Chapter=>{
    const c=lifts[i]
    return {title:c.name,path:'L'+c.id,at,detail,eye,time,duration:11}
  }
  const vantage=(p:Vector,title:string,detail:string,radius:number,yaw:number,time:Chapter['time']='day'):Chapter=>
    ({point:p,title,detail,radius,yaw,time,duration:9})
  const home:Chapter={title:story.name,detail:story.region,duration:9}
  const valley=up.loop[0]
  const peak=model.summit
  const short=Math.min(...span)
  const name=story.name
  const show:Chapter[]=[
    home,
    cable(0,.17,'从山脚上行'),
    vantage(peak.point,'雪道高点',area.top+' m · '+name,Math.min(462,short*.17),model.heading-.58),
    shot(0,story.slope,'跟随滑手下山'),
    shot(1,.36,'滑手视角',true),
    shot(2,.19,'山间转弯'),
    cable(1,.55,'上站在望'),
    shot(3,.55,'雪道中段'),
    {...shot(4,.23,'飘雪中跟滑'),snow:true},
    vantage(valley,'山脚 · 下站',up.name,Math.min(230,short*.08),model.heading+1.1),
    shot(5,.42,'第一视角',true),
    cable(2,.26,'沿山坡上行','sunset'),
    shot(6,.08,'日落时分',false,'sunset'),
    shot(7,.62,'山谷余晖',true,'sunset'),
    {...home,detail:'山间夕照',time:'sunset'},
    cable(0,.41,'模拟夜场 · 上山','night'),
    {...shot(0,.57,'模拟夜场 · 跟滑',false,'night'),snow:true},
    {...home,detail:'模拟夜场 · '+story.region,time:'night'},
  ]
  const landmarks:Resort['landmarks']=[{id:'summit',title:peak.name,icon:'mountain',position:peak.point}]
  for(const route of runs.slice(0,4)) {
    if(landmarks.some(m=>m.id===route.id))continue
    landmarks.push({id:route.id,icon:'flag',title:route.name,position:route.points[Math.floor(route.points.length*.38)]})
  }
  for(const lift of lifts.slice(0,2)) {
    landmarks.push({id:'L'+lift.id,icon:'cable',title:lift.name,position:lift.loop[0]})
  }
  return {...model,name,english:story.english,region:story.region,base:'/resorts/'+model.id,hero,lift,
    heading:model.id==='chongli'||model.id==='genting'||model.id==='wanlong'?model.heading:model.heading+story.yaw,
    show,tour:[0,1,2,3,5,6,7,9].map(n=>show[n]),landmarks,
    cover:'/resorts/'+model.id+'/cover.webp'} satisfies Resort
}
