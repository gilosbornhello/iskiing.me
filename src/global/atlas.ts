import type { Atlas, Lift, Resort, Run, Vector } from '../data/resorts'
import { Way, clamp, mix } from '../scene/field'
import type { SkiField } from './grid'
import { passengerHeight } from './miniatures'
import { atGrade, type Rope, type SiteData, type Slope } from './payload'
import { registerSite, type GlobalSite } from './site'

const labels:Record<string,string>={
  gondola:'吊厢',mixed_lift:'混合索道',chair_lift:'吊椅',magic_carpet:'魔毯',cable_car:'往复式缆车',
  funicular:'缆索铁路',railway:'铁路',rope_tow:'绳牵',drag_lift:'拖牵',platter:'盘式拖牵',
  't-bar':'T 杆拖牵','j-bar':'J 杆拖牵',
}

export interface Track extends Run {
  area:string
  lit:boolean|null
  kind:string
  guestCount:number
}

export interface Haul extends Lift {
  area:string
  kind:string
  label:string
  gondola:boolean
  surface:boolean
}

export interface Support {
  top:Vector
  yaw:number
  stations:boolean
}

export interface Ropeway {
  lift:Haul
  supports:Support[]
}

function smooth(pts:Vector[],field:SkiField,maxStep:number):Vector[]{
  // Cut a few metres off each corner. Endpoints are shared by adjacent lines,
  // and must stay at precisely the surveyed coordinates for junction detection.
  const [x,,z]=pts[0]
  const out:Vector[]=[[x,field.at(x,z),z]]
  const add=(bx:number,bz:number)=>{
    const [ax,,az]=out.at(-1)!
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/maxStep)
    for(let i=1;i<=n;i++){
      const x=mix(ax,bx,i/n),z=mix(az,bz,i/n)
      out.push([x,field.at(x,z),z])
    }
  }
  for(let i=1;i<pts.length-1;i++){
    const a=pts[i-1],b=pts[i],c=pts[i+1]
    const dx=a[0]-b[0],dz=a[2]-b[2],ex=c[0]-b[0],ez=c[2]-b[2]
    const left=Math.hypot(dx,dz),right=Math.hypot(ex,ez)
    const trim=Math.min(left*.34,right*.34,9)
    if(trim<.55||(dx*ex+dz*ez)/(left*right)<-.99){add(b[0],b[2]);continue}
    for(let j=0;j<4;j++){
      const f=(1-j/3)**2*trim/left,g=(j/3)**2*trim/right
      add(b[0]+f*dx+g*ex,b[2]+f*dz+g*ez)
    }
  }
  add(pts.at(-1)![0],pts.at(-1)![2])
  return out
}

function prepareRun(s:Slope,field:SkiField,site:SiteData,coarse:boolean):Track{
  const points=smooth(s.points,field,site.area.km>300?20:12)
  const modelLength=new Way(points,true).length
  const bigger=site.area.km>180||site.r.length>250
  const gap=Math.max(148,site.area.km*1000/(coarse?260:465))
  const guessed=s.kind==='unknown'?'原图未分级，模拟按中级处理。':''
  const indoor=site.area.indoor?'室内坡面与灯光采用模拟值。':''
  return {
    id:s.id,name:s.name,area:s.area,kind:s.kind,lit:s.lit,
    level:atGrade(s.kind),points,length:s.length,modelLength,
    top:Math.round(s.points[0][1]),bottom:Math.round(s.points.at(-1)![1]),
    angle:Math.round(Math.atan2(Math.abs(s.points[0][1]-s.points.at(-1)![1]),s.ground)*180/Math.PI),
    width:null,corridor:s.width,source:site.area.simulation?'estimated':'survey',
    note:site.area.simulation?'基于山体高程设计的模拟滑线，仅供游戏，不能用于实地导航。':guessed+indoor+'开放地图线段，模型对弯道与横坡作了平滑处理。道宽为模拟值。',
    osm:s.refs.filter(key=>/^w\d+$/.test(key)).map(key=>Number(key.slice(1))),
    guestCount:bigger?1:Math.max(1,Math.round(s.ground/gap)),
  }
}

/** The flying transfer has no cables or towers. Give both aircraft separate
 * outbound and return arcs. Spread the terrain clearance over neighbouring
 * samples so a bump on the ground does not make the aircraft pitch sharply. */
function flight(s:Rope,field:SkiField):Ropeway{
  const line=new Way(s.points)
  const steps=Math.ceil(line.length/22),loop:Vector[]=[]
  for(let i=0;i<=2*steps;i++){
    const t=i/steps
    const d=(1-Math.abs(1-t))*line.length
    const p=line.get(d),dir=line.get(d+2).sub(line.get(d-2)).setY(0).normalize()
    const gap=84*Math.sin(t*Math.PI)
    const x=p.x+dir.z*gap,z=p.z-dir.x*gap
    const y=field.at(x,z)+7+Math.abs(Math.sin(t*Math.PI))*142
    loop.push([x,y,z])
  }
  for(let pass=0;pass<2;pass++){
    const heights=loop.map(p=>p[1])
    for(let i=0;i<loop.length;i++){
      let weight=0,y=0
      for(let k=-9;k<=9;k++){
        const j=i+k
        if(!loop[j])continue
        const w=10-Math.abs(k)
        weight+=w
        y+=heights[j]*w
      }
      loop[i][1]=Math.max(heights[i]-3,y/weight)
    }
  }
  // Ease to the actual loading point on both ends. Unconstrained smoothing
  // can otherwise move a station tens of metres above the skiers.
  for(let i=0;i<=2*steps;i++){
    const p=loop[i]
    const d=Math.min(i,Math.abs(steps-i),2*steps-i)
    if(d<9){
      const u=d/9
      const floor=field.at(p[0],p[2])+7
      const end=loop[d===i?0:Math.abs(steps-i)===d?steps:2*steps]
      const hover=field.at(end[0],end[2])+7
      p[1]=Math.max(floor,mix(hover,p[1],u*(2-u)))
    }
  }
  loop[2*steps]=[...loop[0]]
  const arc=new Way(loop,true)
  const lift:Haul={
    id:s.id,name:s.name,area:s.area,kind:s.kind,label:'模拟直升机接驳',gondola:true,surface:false,
    type:'chair',flight:true,seats:5,count:2,length:arc.distances[steps],
    drop:Math.round(s.points.at(-1)![1]-s.points[0][1]),cabinSpeed:27,
    upSamples:steps+1,upEnd:arc.distances[steps]/arc.length,loop,
  }
  return {lift,supports:[]}
}

function prepareLift(s:Rope,field:SkiField,site:SiteData,coarse:boolean):Ropeway{
  if(s.kind==='airlift')return flight(s,field)
  const line=new Way(s.points)
  const length=line.length
  const rail=s.kind==='railway'||s.kind==='funicular'
  const gondola=s.kind==='gondola'||s.kind==='cable_car'||rail
  const surface=!gondola&&!['mixed_lift','chair_lift'].includes(s.kind)
  const spacing=surface?48:gondola?117:96
  const endOffset=Math.min(19,length*.19)
  const ds=[0,endOffset]
  const pieces=Math.max(1,Math.round((length-2*endOffset)/spacing))
  for(let k=1;k<=pieces;k++)ds.push(mix(endOffset,length-endOffset,k/pieces))
  ds.push(length)
  const half=clamp(length*.055,.45,surface?1.15:gondola?2.9:2.35)
  const sample=(d:number)=>{
    const p=line.get(d),a=line.get(d-2),b=line.get(d+2)
    const yaw=Math.atan2(b.x-a.x,b.z-a.z)
    const nx=Math.cos(yaw),nz=-Math.sin(yaw)
    let ground=field.at(p.x,p.z)
    for(const shift of [-half,half])ground=Math.max(ground,field.at(p.x+nx*shift,p.z+nz*shift))
    return {x:p.x,z:p.z,nx,nz,yaw,ground}
  }
  const profiles=ds.map(sample)
  const deck=profiles.map((p,i)=>p.ground+(surface?4.25:i===0||i===ds.length-1?5.4:gondola?15:12))
  const entries:{x:number,z:number,nx:number,nz:number,k:number,t:number,sag:number}[]=[]
  for(let k=0;k<ds.length-1;k++){
    const n=Math.max(2,Math.ceil((ds[k+1]-ds[k])/(surface?5:8)))
    for(let i=0;i<n;i++){
      const t=i/n
      const p=sample(mix(ds[k],ds[k+1],t))
      const sag=surface?0:.048*(ds[k+1]-ds[k])*t*(1-t)
      const clear=surface?3.95:4.45
      const need=p.ground+clear+sag-mix(deck[k],deck[k+1],t)
      if(need>0){deck[k]+=need;deck[k+1]+=need}
      entries.push({...p,k,t,sag})
    }
  }
  entries.push({...profiles.at(-1)!,k:ds.length-2,t:1,sag:0})
  const supports=profiles.map((p,i):Support=>({
    top:[p.x,deck[i],p.z],yaw:p.yaw,stations:i===0||i===ds.length-1,
  }))
  const loop:Vector[]=[]
  const station:number[]=[],position:number[]=[]
  const along=(index:number,sign:number)=>{
    const p=entries[index]
    loop.push([p.x+sign*half*p.nx,mix(deck[p.k],deck[p.k+1],p.t)-p.sag,p.z+sign*half*p.nz])
    station.push(p.k);position.push(p.t)
  }
  const turn=(index:number,sign:number)=>{
    const p=profiles[index]
    for(let j=1;j<8;j++){
      const a=j*Math.PI/8
      const cross=sign*half*Math.cos(a),ahead=sign*half*Math.sin(a)
      loop.push([p.x+p.nx*cross-p.nz*ahead,deck[index],p.z+p.nz*cross+p.nx*ahead])
      station.push(index);position.push(0)
    }
  }
  for(let i=0;i<entries.length;i++)along(i,1)
  const upSamples=loop.length
  turn(profiles.length-1,1)
  for(let i=entries.length-1;i>=0;i--)along(i,-1)
  turn(0,-1)
  loop.push([...loop[0]])
  station.push(0);position.push(0)
  if(surface)for(const p of loop){
    // A moving carpet or drag lift follows the snow, with no suspended cabin.
    p[1]=field.at(p[0],p[2])+passengerHeight+(s.kind==='magic_carpet'?.16:.025)
  }else{
    // Check both directions, including the terminal arcs and the interiors
    // of chords crossing a sharp ridge. Raise whole sheaves, never individual
    // moving seats, so the steel and every passenger share one continuous loop.
    const raise=new Float32Array(supports.length)
    let changed=false
    for(let j=1;j<loop.length;j++){
      const a=loop[j-1],b=loop[j]
      let need=0
      for(let n=0;n<=4;n++){
        const t=n*.25
        const h=field.at(mix(a[0],b[0],t),mix(a[2],b[2],t))
        need=Math.max(need,h+4.38-mix(a[1],b[1],t))
      }
      if(need<=0)continue
      changed=true
      for(let n=j-1;n<=j;n++){
        const i=station[n]
        raise[i]=Math.max(raise[i],need)
        if(position[n])raise[i+1]=Math.max(raise[i+1],need)
      }
    }
    if(changed){
      for(let i=0;i<supports.length;i++)supports[i].top[1]+=raise[i]
      for(let i=0;i<loop.length;i++){
        const k=station[i],t=position[i]
        loop[i][1]+=t?mix(raise[k],raise[k+1],t):raise[k]
      }
    }
  }
  const arc=new Way(loop,true)
  const measured=s.duration?s.length/s.duration:0
  const speed=measured>.35&&measured<15?measured:rail?6.5:surface?1.7:gondola?5.2:3.4
  const gap=Math.max(87,site.l.length*(coarse?4.2:2.7))
  const count=Math.max(2,Math.min(54,Math.round(arc.length/gap/2)*2))
  const seats=surface?2:(s.seats??(gondola?8:4))
  const label=(s.seats&&s.seats>1?s.seats+' 人':'')+(labels[s.kind]??'上山线')
  // Historical map suffixes on the two Sun Mountain lifts read like a live
  // status. Keep the raw labels in the source export, omit them on the map.
  const name=site.id==='yabuli'?s.name.replace(/\s*对客开放区?$/,''):s.name
  const lift:Haul={
    id:s.id,name,area:s.area,kind:s.kind,label,gondola,surface,
    type:s.kind==='mixed_lift'?'mixed':s.bubble&&!gondola?'bubble':'chair',
    seats,count,length:s.length,drop:Math.round(s.points.at(-1)![1]-s.points[0][1]),
    cabinSpeed:speed,upSamples,upEnd:arc.distances[upSamples-1]/arc.length,loop,
  }
  return {lift,supports}
}

export function compileAtlas(data:SiteData,field:SkiField,slopes:Slope[],ropes:Rope[],coarse:boolean){
  const runs=slopes.map(s=>prepareRun(s,field,data,coarse))
  const ropeways=ropes.map(s=>prepareLift(s,field,data,coarse))
  const lifts=ropeways.map(r=>r.lift)
  const [lon,lat]=data.origin,[mn,me]=data.metres
  const site:GlobalSite={
    area:data.area,
    xy:(lng,phi)=>{
      const x=(phi-lat)*mn,z=(lng-lon)*me
      return [x,field.at(x,z,field.dem.at(x,z)-field.datum),z]
    },
    geo:(x,z)=>[lon+z/me,lat+x/mn],
    runs:new Map(slopes.map(s=>[s.id,{kind:s.kind,lit:s.lit,area:s.area,ground:s.ground,refs:s.refs}])),
    lifts:new Map(ropes.map(s=>[s.id,{kind:s.kind,lit:null,area:s.area,ground:s.ground,refs:s.refs,seats:s.seats,duration:s.duration}])),
  }
  const atlas:Atlas={
    version:1,datum:field.datum,routes:runs,lifts,
    carpets:ropeways.filter(r=>r.lift.kind==='magic_carpet').map(r=>r.supports.map(({top:[x,,z]})=>[x,field.at(x,z),z])),
    jumps:[],kickers:[],pipePlan:0,lamps:[],
  }
  registerSite(atlas,site)
  return {atlas,runs,lifts,ropeways,site}
}

const preferred:Record<string,string>={
  chongli:'8C',genting:'8C',wanlong:'07',qianhai:'R01',dolomiti:'01',
}

export function describe(data:SiteData,board:ReturnType<typeof compileAtlas>):Resort{
  const {runs,lifts,atlas}=board
  const a=data.area
  const stations=lifts.flatMap(l=>[l.loop[0],l.loop[l.upSamples-1]])
  const rank=(r:Track,i:number)=>{
    const length=r.modelLength
    const grade=r.kind==='intermediate'?1:r.level==='easy'?.91:r.kind==='unknown'?.66:.8
    const descent=(r.top-r.bottom)/Math.max(length,1)
    const named=r.name==='未命名雪道'?.78:1
    const start=r.points[0]
    // Long sightseeing relations can span a valley with only a few sampled
    // vertices. Prefer a densely surveyed piste with an open launch area.
    const density=clamp((data.r[i][8].length/3-1)*130/length,.16,1)
    const clear=stations.some(([x,,z])=>Math.hypot(start[0]-x,start[2]-z)<15)?.38:1
    const horizon=length/Math.max(1,Math.ceil(length/20))
    let distance=0,launch=start[1]
    for(let j=1;j<r.points.length&&distance<horizon;j++){
      const a=r.points[j-1],b=r.points[j],step=Math.hypot(b[0]-a[0],b[2]-a[2])
      if(step>0)launch=mix(a[1],b[1],Math.min(1,(horizon-distance)/step))
      distance+=step
    }
    const initial=(start[1]-launch)/Math.max(1,horizon)
    const usable=initial<-.075?.01:initial>.76?.22:initial<.01?.76:1
    return density*clear*usable*grade*named*Math.pow(length,.57)*clamp(descent+.26,.24,.56)
  }
  const sorted=runs.map((run,i)=>({run,score:rank(run,i)})).sort((a,b)=>b.score-a.score).map(r=>r.run)
  const hero=runs.find(r=>r.id===preferred[a.id])??sorted[0]
  const first=hero.points[0],last=hero.points.at(-1)!
  const peak=runs.reduce((p,r)=>r.points[0][1]>p[1]?r.points[0]:p,first)
  const summit:Vector=[peak[0],peak[1]+5,peak[2]]
  const bestLift=(l:Haul)=>{
    const end=l.loop[l.upSamples-1]
    return Math.hypot(end[0]-first[0],end[2]-first[2])+(l.surface?1100:0)-(l.drop??0)*.8
  }
  const cable=lifts.find(l=>l.id===({chongli:'Y1',genting:'Y1',wanlong:'W1'} as Record<string,string>)[a.id])
    ??[...lifts].sort((a,b)=>bestLift(a)-bestLift(b))[0]
  const heading=a.id==='chongli'?1.23:a.id==='genting'?.2:a.id==='wanlong'?1.85:
    Math.atan2(last[0]-first[0],last[2]-first[2])
  const region=[a.country,a.region,a.city].filter(Boolean).join(' · ')
  const center:Vector=[0,a.indoor?(first[1]+last[1])*.5:(a.top+a.low)*.5-atlas.datum,0]
  const landmarks:Resort['landmarks']=[{id:'summit',title:'雪道高点',icon:'mountain',position:summit}]
  if(cable)landmarks.push({id:'L'+cable.id,title:cable.name,icon:'cable',position:cable.loop[0]})
  if(a.id==='chongli'){
    const other=lifts.find(l=>l.id==='W1')
    if(other)landmarks.push({id:'LW1',title:'万龙 · 一索',icon:'cable',position:other.loop[0]})
  }
  for(const route of [hero,...runs.filter(r=>r.id==='YW'||r.id==='WY')]){
    landmarks.push({id:route.id,title:route.name,icon:'flag',position:route.points[Math.floor(route.points.length*.32)]})
  }
  const opening={title:a.name,detail:region,duration:9}
  const ride={title:hero.name,detail:'沿雪道下滑',duration:14,path:hero.id,at:.13}
  const show:Resort['show']=[opening]
  if(cable)show.push({title:cable.name,detail:'沿上山线观景',duration:12,path:'L'+cable.id,at:.18})
  show.push(
    {title:'雪道高点',detail:a.name,duration:9,point:summit,radius:Math.min(390,Math.max(96,a.longest*.16)),yaw:heading},
    ride,
  )
  for(const other of sorted.filter(r=>r!==hero&&r.modelLength>170).slice(0,3)){
    show.push({title:other.name,detail:a.name,duration:12,path:other.id,at:.11})
  }
  if(a.id==='chongli')show.push({title:'万龙 · 金龙道',detail:'模拟下滑',duration:13,path:'07',at:.21})
  show.push({...ride,detail:'滑手视角',eye:true,time:'sunset',at:.29})
  show.push({...opening,time:'sunset',detail:'山间夕照'})
  const keys=[...(cable?['L'+cable.id]:[]),hero.id,...(a.id==='chongli'?['07','YW','WY','LW1']:[])]
  return {
    id:a.id,name:a.name,english:a.local,region,simulation:a.simulation,base:'/global',scale:1000,center,heading,tilt:.71,
    elevation:a.top,hero:hero.id,lift:cable?.id??'',cover:'/preview.jpg',counts:[runs.length,lifts.length,0],
    summit:{name:'雪道高点',point:summit,radius:240,yaw:heading},
    landmarks,highlights:[...new Set([...keys,...sorted.slice(0,8).map(r=>r.id)])],
    tour:show.filter(s=>!s.eye&&!s.time),show,
    sources:a.simulation?'<p>公开高程上的模拟雪线。'+
      (a.simulation==='air'?'直升机与接驳航线均为模拟，本场景不含索道。':'拖牵轨迹来自 OpenSkiData，雪线按山体设计。')+
      '仅供游戏，请勿用于现场导航。</p><p><a href="/resorts/'+a.id+'/scenario.json" download>场景与来源</a> · <a href="/global/credits.html#terrain">高程署名</a></p>':
      '<p>OpenSkiData · '+data.date+' 快照。线路来自开放地图，建筑、道宽、灯光与索道运行均为模拟。'+
      '场区包含分段及共享线路，不代表实时开放情况。请勿用于现场导航。</p>'+
      '<p><a href="/global/credits.html" target="_blank" rel="noopener">地图来源、地形署名与数据下载</a></p>',
  }
}
