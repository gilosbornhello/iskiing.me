import type { Area } from './geo'
import { bearing, distance, fmt, measure, plain, searchKey } from './geo'
import { getDriveRoute, loadTransport, type DrivePair, type StopKind, type TransportStop } from '../global/transport'
import { icon } from './symbols'
import type { FlatMap } from './flat'

const labels={airport:'机场',rail:'火车站',highspeed:'高铁站'} as const
const kinds=['all','airport','highspeed','rail'] as const
type Kind=StopKind|'all'
const minute=(n:number)=>{
  const m=Math.round(n)
  return m>=60?Math.trunc(m/60)+' 小时'+(m%60?' '+m%60+' 分':''):m+' 分'
}
const tag=(s:TransportStop)=>s.iata?' · '+s.iata:''
type Ranked={s:TransportStop,d:number}

/** Read only the destination's offline station index, and bring the optional
 * international airport index into memory for country-crossing searches. */
export class Travel{
  private area:Area
  private map:FlatMap
  private stops:Ranked[]=[]
  private kind:Kind='all'
  private query=''
  private leg:'to'|'from'='to'
  private selected?:TransportStop
  private pair?:DrivePair
  private waiting=false
  private global=false
  private failed=false
  private closed=false
  private wanted=''
  private notify:()=>void
  private selectedRows:TransportStop[]=[]
  private pending=0
  constructor(map:FlatMap,area:Area,notify:()=>void){
    this.map=map
    this.area=area
    this.notify=notify
  }
  start(id=''){
    this.wanted=id
    this.map.fit([this.area],83)
    return this.load(this.area.code)
  }
  close(){this.closed=true;this.map.transport()}
  private async load(scope:string){
    this.pending++
    try{
      const stations=await loadTransport(scope)
      if(this.closed)return
      if(scope==='*')this.global=true
      const seen=new Set(this.stops.map(v=>v.s.id))
      for(const s of stations)if(!seen.has(s.id))this.stops.push({s,d:distance(this.area,s)})
      this.stops.sort((a,b)=>a.d-b.d)
      this.failed=false
      if(this.wanted){
        const selected=this.stops.find(v=>v.s.id===this.wanted)
        if(selected){this.wanted='';await this.select(selected.s)}
      }
      if(scope!=='*'&&(!this.stops.length||this.wanted||this.query))await this.load('*')
    }catch{
      this.failed=true
      if(scope!=='*'&&!this.closed)await this.load('*')
    }finally{
      this.pending--
      if(!this.closed)this.notify()
    }
  }
  search(query:string){
    this.query=query.trim()
    if(this.query&&!this.global&&!this.pending)void this.load('*')
    this.notify()
  }
  select(s:TransportStop){
    this.leg='to'
    this.selected=s
    this.waiting=s.code==='CN'&&this.area.code==='CN'
    this.pair=undefined
    this.map.fit([this.area,s],4)
    this.notify()
    if(!this.waiting)return
    return getDriveRoute(s.id,this.area.id).then(pair=>{
      if(this.closed||this.selected?.id!==s.id)return
      this.pair=pair
      if(pair)this.map.fit([...pair.to.points.map(([lon,lat])=>({lon,lat})),s,this.area],3)
    }).catch(()=>{}).finally(()=>{
      if(!this.closed&&this.selected?.id===s.id){this.waiting=false;this.notify()}
    })
  }
  clear(){
    this.selected=undefined;this.pair=undefined
    this.map.fit([this.area],83);this.notify()
  }
  get id(){return this.selected?.id}
  handle(b:HTMLButtonElement){
    if(b.dataset.stop){
      const stop=this.stops.find(v=>v.s.id===b.dataset.stop)
      if(stop)this.select(stop.s)
    }else if(b.dataset.kind){
      this.kind=b.dataset.kind as Kind
      this.notify()
      if(this.selectedRows.length)this.map.fit([this.area,...this.selectedRows.slice(0,4)],6)
    }else if(b.hasAttribute('data-goback'))this.clear()
    else if(b.hasAttribute('data-reload'))void this.load(this.area.code)
    else if(b.dataset.road){
      this.leg=b.dataset.road==='to'?'to':'from'
      const leg=this.pair?.[this.leg]
      if(leg)this.map.fit([this.area,this.selected!,...leg.points.map(([lon,lat])=>({lon,lat}))],3)
      this.notify()
    }
  }
  html(){
    const from=this.area
    const selected=this.selected
    const base=`<p class="a-station-intro">${icon('pin',15)}${plain(from.name)} <span>· ${plain(from.country)}</span></p>`
    const credits='<a class="a-credit" href="/global/credits.html#transport">OurAirports · GeoNames · © OpenStreetMap 贡献者<br>Geofabrik 路网及交通资料说明</a>'
    if(selected){
      const s=selected,pair=this.pair
      this.map.transport({focus:s,list:[],road:pair?.[this.leg]})
      return `${base}<div class="a-trip">
        <button class="a-step" data-goback>${icon('prev',16)}附近站点</button>
        <h3>${icon(s.kind==='airport'?'flight':'train',20)}${plain(s.name)}${plain(tag(s))}</h3>
        <p>${labels[s.kind]} · 位于雪场${bearing(from,s)}方 · 直线 ${measure(distance(s,from))}</p>
        ${pair?`<div class="a-drive" role="group" aria-label="行驶方向">${(['to','from'] as const).map(k=>
          `<button data-road="${k}" aria-pressed="${k===this.leg}">${k==='to'?'去程':'回程'}<b>${pair[k].km.toFixed(2)} km</b><small>约 ${minute(pair[k].minutes)}</small></button>`).join('')}</div>
          <p class="a-walk">${plain(this.leg==='to'?pair.origin:pair.destination)} ${icon('arrow',16)} ${plain(this.leg==='to'?pair.destination:pair.origin)}</p>
          <p class="p-note">道路估算基于 ${plain(pair.date)} 的 OSM 数据。两向分别计算，端点为邻近接驳处，未计实时拥堵。出发前请核对入口与通行情况。</p>`:
          `<p class="p-muted">${this.waiting?'正在查询去程与回程…':'暂缺这两个地点的道路资料。虚线仅表示直线距离。'}</p>`}
        <a class="a-step" href="${plain(s.source)}">查看站点资料 ${icon('external',15)}</a>
        </div>${credits}`
    }
    const key=searchKey(this.query)
    const visible=this.stops.filter(({s})=>(this.kind==='all'||s.kind===this.kind)&&(!key||
      [s.name,s.local,...s.aliases,s.iata].some(n=>n&&searchKey(n).includes(key))))
    this.selectedRows=visible.slice(0,40).map(v=>v.s)
    this.map.transport({list:this.selectedRows})
    return `${base}<div class="p-tabs a-filters">${kinds.map(k=>`<button data-kind="${k}" aria-pressed="${k===this.kind}">${k==='all'?'全部':labels[k]}</button>`).join('')}</div>
      <div class="a-amount"><strong>${this.pending?'正在加载交通资料…':fmt(visible.length)+' 处 · 按直线距离'}</strong><span>${visible.length>40?'最近 40 处':''}</span></div>
      ${!visible.length&&!this.pending?`<p class="p-muted">${this.failed?'站点数据暂不可用。<button data-reload>重试</button>':'未找到匹配的站点，请换个关键词或类别。'}</p>`:''}
      <div class="a-stop-list">${visible.slice(0,40).map(({s,d})=>`<button data-stop="${s.id}">
        ${icon(s.kind==='airport'?'flight':'train',18)}
        <span><b>${plain(s.name)}${plain(tag(s))}</b><small>${labels[s.kind]} · ${bearing(from,s)} · ${measure(d)}</small></span>${icon('next',15)}</button>`).join('')}</div>
      ${credits}`
  }
}
