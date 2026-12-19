import './map.css'
import { isFavorite, toggleFavorite } from '../account'
import { fetchSite } from '../global/payload'
import type { GlobalCatalog } from '../global/catalog'
import { accepts, categories, filters, indexCatalog, levelNames, matches, searchAreas } from './regions'
import { icon, type SymbolName } from './symbols'
import { city, distance, bearing, fmt, latitude, longitude, measure, plain, url, type Area, type Geo } from './geo'
import type { Surface } from './panel'
import { drawRows, pills, preview, queryField, quickStops, traceBox } from './directory'
import { FlatMap } from './flat'
import { Ground, palette, type SkiLine } from './ground'
import { Travel } from './travel'

type Mode='browse'|'detail'|'traffic'|'cluster'|'near'|'search'|'trace'|'jump'
const tools=[
  ['world','globe','全球'],['travel','train','交通'],['layers','layers','图层'],['plus','plus','放大'],
  ['minus','minus','缩小'],['full','fit','全屏']
] as const
const keyNames={easy:'初级',intermediate:'中级',advanced:'高级及以上',unknown:'未分级',lift:'上山线'}
function button(what:string,symbol:SymbolName,title:string){
  return `<button class="p-icon" data-map="${what}" aria-label="${title}" title="${title}">${icon(symbol,20)}</button>`
}
function shell(){
  return `<div class="a-world" data-mode="browse">
    <header class="a-header">${button('back','back','返回上一级')}
      <button class="a-home" data-action="dismiss" aria-label="返回地球">${icon('globe')}</button>
      ${queryField('','搜雪场或车站')}
      ${button('share','share','分享地图')}
      <button class="a-direct" data-map="jump">${icon('pin',18)}方位直达</button>
    </header>
    <div class="a-surface">
      <div class="a-drawing"></div>
      <div class="a-toolbar">${tools.map(([key,name,title])=>`<button data-map="${key}" aria-label="${title}" title="${title}">${icon(name,20)}${name==='plus'||name==='minus'||name==='fit'?'':'<small>'+title+'</small>'}</button>`).join('')}</div>
      <div class="a-layers" hidden></div>
      <button class="a-prompt" data-map="browse">${icon('list',16)}<span></span> ${icon('down',15)}</button>
    </div>
    <section class="a-sheet" aria-label="雪场目录">
      <button class="a-grip" data-map="expand" aria-label="展开或收起目录"><i></i></button>
      <div class="a-info"></div>
      <div class="a-scroll"></div>
    </section>
    <nav class="a-quick" aria-label="热门雪区">${quickStops.map((a,i)=>`<button data-id="${a.id}">${i===0?'崇礼':plain(a.name.split(' · ').at(-1)!)}</button>`).join('')}</nav>
    <div class="a-share" hidden><input aria-label="地图链接" readonly>${button('unshare','close','关闭分享')}</div>
  </div>`
}
export class AtlasMap {
  private panel:Surface
  private table:GlobalCatalog
  private index:Map<string,Area>
  private map:FlatMap
  private root:HTMLElement
  private sheet:HTMLElement
  private head:HTMLElement
  private search:HTMLInputElement
  private mode:Mode='browse'
  private path:string[]=[]
  private filter=0
  private tags:string[]=[]
  private selected:Area
  private list:Area[]=[]
  private transport?:Travel
  private active?:SkiLine
  private limit=24
  private token=0
  private follow=0
  private no3d=false
  private warmId=''
  private opening:Promise<void>=Promise.resolve()
  async initial(){
    await Promise.all([this.opening,this.map.reference.ready])
  }
  private ready?:Promise<Ground>
  private contacts:Area[]=[]
  private drag=0
  private moved=false
  constructor(panel:Surface,table:GlobalCatalog){
    this.panel=panel;this.table=table;this.index=indexCatalog(table)
    const params=panel.portal.settings
    const area=this.index.get(params.get('resort')||'')||panel.portal.area
    this.selected=area
    panel.root.querySelector<HTMLElement>('.p-head')!.hidden=true
    panel.el.innerHTML=shell()
    this.root=panel.el.querySelector('.a-world')!
    this.sheet=this.root.querySelector('.a-scroll')!
    this.head=this.root.querySelector('.a-info')!
    this.search=this.root.querySelector('input[type=search]')!
    this.map=new FlatMap(this.root.querySelector('.a-drawing')!,{
      group:items=>this.cluster(items),area:a=>this.pick(a),
      station:s=>this.transport?.select(s),
      inspect:point=>this.neighbourhood(point),
      track:l=>{if(this.mode==='trace')this.showTrace(l);else void this.examine(this.selected,l)}
    })
    panel.onExit(()=>{this.transport?.close();this.map.destroy();this.token++;this.halt()})
    this.attach()
    this.no3d=params.get('compat')==='1'
    const lat=Number(params.get('lat')),lon=Number(params.get('lon'))
    if(this.no3d||params.get('preview')==='1')this.opening=this.examine(area)
    else if(params.get('traffic')==='1')this.opening=this.travel(params.get('stop')||'')
    else if(params.get('focus')==='1')this.pick(area)
    else if(params.has('lat')&&params.has('lon')&&Number.isFinite(lat+lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180){
      this.neighbourhood({lat,lon},true)
    }else if(params.has('q')){
      this.search.value=(params.get('q')||'').slice(0,72)
      this.updateQuery()
    }else this.browse()
  }
  private fullscreen(full:boolean){
    this.root.classList.toggle('a-big',full)
    const button=this.root.querySelector<HTMLButtonElement>('[data-map=full]')!
    button.setAttribute('aria-pressed',String(full))
    button.title=full?'退出全屏':'全屏'
    button.setAttribute('aria-label',button.title)
    button.innerHTML=icon(full?'shrink':'fit',19)
  }
  private move(mode:Mode){
    this.token++
    this.halt()
    if(this.transport&&mode!=='traffic'){this.transport.close();this.transport=undefined}
    if(mode!=='search'&&mode!=='traffic')this.search.value=''
    if(mode!=='trace')this.active=undefined
    this.mode=mode
    this.root.dataset.mode=mode
    this.search.placeholder=mode==='traffic'?'搜机场、车站或机场代码':'搜雪场或车站'
    this.root.classList.remove('a-open')
    this.root.querySelector<HTMLElement>('.a-layers')!.hidden=true
    this.root.querySelector<HTMLElement>('.a-share')!.hidden=true
    this.root.querySelector('[data-map=travel]')!.setAttribute('aria-pressed',String(mode==='traffic'))
    this.fullscreen(false)
    if(!['detail','trace','traffic'].includes(mode)){
      this.map.select()
      this.map.mark()
    }
    this.sheet.scrollTop=0
    this.limit=24
    this.head.innerHTML=''
    this.sheet.innerHTML=''
  }
  private labelled(title:string,subtitle:string,action?:[string,string,SymbolName]){
    const text=title+' · '+subtitle
    this.root.querySelector('.a-prompt span')!.textContent=text
    this.head.innerHTML=`<div class="a-heading"><div><h2>${plain(title)}</h2><p>${plain(subtitle)}</p></div>
      ${action?`<button class="a-heading-link" data-map="${action[0]}">${plain(action[1])} ${icon(action[2],15)}</button>`:''}</div>`
  }
  private pathBar(){
    return `<nav class="a-path" aria-label="已选地区">
      ${['全球',...this.path].map((key,i)=>`${i?icon('next',14):''}<button data-path="${i}" ${i===this.path.length?'aria-current="location"':''}>${plain(key)}</button>`).join('')}</nav>`
  }
  private browse(recenter=true){
    this.move('browse')
    const n=this.path.length
    this.list=this.table.areas.filter(a=>accepts(a,this.filter)&&matches(a,this.path))
    this.map.areaList(this.list)
    const groups=categories(this.list,n)
    const direct=n>=3||groups.length<=1&&n>=1||this.list.length<=6
    this.tags=groups.map(g=>g.label)
    if(recenter){
      if(n&&this.list.length)this.map.fit(this.list,18)
      else this.map.world()
    }
    this.labelled(this.path.at(-1)||'全球雪场地图',
      fmt(this.list.length)+' 条场区记录'+(!n?' · '+groups.length+' 个国家和地区':' · '+(filters[this.filter]||'全部难度')),
      n?['up','上一级','prev']:['expand','地区目录','list'])
    this.head.insertAdjacentHTML('beforeend',(n?this.pathBar():'')+pills(this.filter))
    this.sheet.innerHTML=`<div class="a-amount"><strong>${direct?'按雪场':'按'+levelNames[n]}</strong><span>${direct?fmt(this.list.length):'共 '+groups.length+' 个'}</span></div>
      ${direct?'<div class="a-list"></div>':`<div class="a-countries">${groups.map((g,i)=>
        `<button data-branch="${i}" title="${plain(g.label)}"><b>${plain(g.label)}</b><small>${fmt(g.count)}</small></button>`).join('')}</div>`}`
    if(direct)this.renderList()
    const bar=this.head.querySelector('.a-path')
    if(bar)bar.scrollLeft=bar.scrollWidth
    this.head.querySelector('.a-filters [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  private renderList(){
    const box=this.sheet.querySelector<HTMLElement>('.a-list')
    if(box)drawRows(box,this.list,this.limit)
  }
  private updateQuery(){
    const query=this.search.value.trim()
    if(this.transport){
      if(this.transport.id)this.transport.clear()
      this.transport.search(query)
      return
    }
    if(!query){this.browse();return}
    this.move('search')
    this.root.classList.add('a-open')
    const pool=this.table.areas.filter(a=>accepts(a,this.filter))
    if(accepts(this.table.featured,this.filter))pool.unshift(this.table.featured)
    this.list=searchAreas(pool,query)
    this.map.areaList(this.list)
    if(this.list.length)this.map.fit(this.list,12)
    this.labelled('搜索结果',fmt(this.list.length)+' 个匹配场区',['browse','返回目录','prev'])
    this.head.insertAdjacentHTML('beforeend',pills(this.filter))
    this.sheet.innerHTML='<div class="a-list"></div><button class="a-step" data-map="station-search">'+icon('train',17)+'在交通站点中搜索</button>'
    this.renderList()
    if(!this.list.length)this.sheet.prepend(this.sheet.lastElementChild!)
  }
  private cluster(items:Area[]){
    this.move('cluster')
    this.list=items
    this.map.areaList(items)
    this.map.fit(items,3.5)
    const where=items.every(a=>a.code===items[0].code)?items[0].country:'这片雪区'
    this.labelled(where,fmt(items.length)+' 条场区记录 · 按地理位置聚合',['browse','地区目录','list'])
    this.sheet.innerHTML='<div class="a-list"></div>'
    this.renderList()
  }
  private neighbourhood(pos:Geo,zoom=false){
    this.move('near')
    const candidates=this.table.areas.filter(a=>accepts(a,this.filter))
    const ordered=candidates.map(a=>({a,d:distance(pos,a)})).sort((a,b)=>a.d-b.d).slice(0,48)
    this.list=ordered.map(v=>v.a)
    this.map.areaList(candidates)
    this.map.mark(pos)
    if(zoom)this.map.fit([pos,...this.list.slice(0,6)],42)
    this.labelled('按距离查找',latitude(pos.lat)+' · '+longitude(pos.lon),['browse','地区目录','list'])
    this.sheet.innerHTML=`<p class="a-instruction">从选点到雪场的直线距离，地图上方为北。</p>${this.nearbyList(pos,this.list)}`
  }
  private nearbyList(pos:Geo,areas:Area[]){
    return `<div class="a-stop-list">${areas.map(a=>`<button data-id="${a.id}">${icon('compass',18)}
      <span><b>${plain(a.name)}</b><small>${plain(a.country)} · ${fmt(a.runs)} 条雪道</small></span>
      <em>${bearing(pos,a)} · ${measure(distance(pos,a))}</em></button>`).join('')}</div>`
  }
  private direct(){
    this.move('jump')
    const a=this.selected
    this.contacts=this.table.areas.filter(r=>a.id!==r.id&&accepts(r,this.filter)).sort((b,c)=>distance(a,b)-distance(a,c)).slice(0,40)
    this.map.select(a);this.map.areaList(this.contacts)
    this.map.fit([a,...this.contacts.slice(0,5)],16)
    this.labelled('方位直达','从 '+a.name+' 出发 · 直线距离',['browse','地区目录','list'])
    this.sheet.innerHTML=`<button class="a-step" data-map="detail">${icon('focus',16)}回到 ${plain(a.name)}</button>${this.nearbyList(a,this.contacts)}`
  }
  private pick(a:Area){
    this.search.blur()
    this.move('detail')
    this.selected=a
    this.map.select(a)
    this.map.showLine()
    this.map.areaList(this.table.areas.filter(r=>r.id!==a.id&&distance(a,r)<120))
    this.map.fit([a],Math.max(10,Math.min(90,a.longest*.006)))
    this.warm(a)
    this.labelled(a.name,city(a),['browse','地区目录','list'])
    this.sheet.innerHTML=`<div class="a-card">
      <div class="a-snapshot"><button data-map="trace" aria-label="查看北向雪道图">${traceBox()}</button>
        <div><strong>${fmt(a.runs)} 条雪道</strong><span>总长 ${a.km.toFixed(1)} km</span><span>高差 ${fmt(a.drop)} m</span><span>${a.lifts?fmt(a.lifts)+' 条上山线':'上山线待补'}</span></div></div>
      <div class="p-row">${this.no3d?'<button class="p-main" data-map="trace">查看线路</button>':`<a class="p-main" href="${url('mountain',a.id,{gear:this.panel.portal.gear()})}">${icon('mountain',18)}进入雪场</a>
        <a class="p-line" href="${this.panel.portal.launch('play',{resort:a.id})}">${icon('play',15)}开滑</a>`}
        <button class="p-icon" data-map="like" aria-label="收藏雪场" aria-pressed="${isFavorite(a.id)}">${icon('heart',18)}</button></div>
      <div class="a-tools"><button data-map="trace">${icon('map',17)}平面雪道图</button><button data-map="travel">${icon('train',17)}交通</button>
        <button data-map="fly">${icon('globe',17)}地球定位</button></div>
      <p class="p-note">${plain(a.local!==a.name?a.local+' · ':'')}${latitude(a.lat)} · ${longitude(a.lon)}${a.named?'':'<br>未命名场区，地名仅作位置参考。'}</p>
      <div class="a-bars">${a.grades.map((n,i)=>`<span style="--bar:${[palette.easy,palette.intermediate,palette.advanced,palette.unknown][i]}">
        <b>${fmt(n)}</b>${['初级','中级','高级及以上','未分级'][i]}</span>`).join('')}</div></div>
        <button class="a-step" data-map="jump">${icon('compass',17)}附近雪场及方位 ${icon('next',14)}</button>`
    void preview(this.sheet.querySelector<SVGElement>('.a-traces')!,a.id,this.panel.abort.signal)
  }
  private travel(stop='',query=''){
    this.transport?.close()
    this.search.blur()
    this.move('traffic')
    this.search.value=query
    this.map.select(this.selected);this.map.areaList([])
    this.labelled('交通与区划','机场、高铁与火车站',['detail','雪场','prev'])
    this.transport=new Travel(this.map,this.selected,()=>{
      if(!this.transport||this.panel.closed)return
      this.sheet.innerHTML=this.transport.html()
      this.sheet.scrollTop=0
      if(this.transport.id)this.search.blur()
    })
    this.warm(this.selected)
    const ready=this.transport.start(stop)
    this.transport.search(query)
    return ready
  }
  private cached(a:Area){
    if(this.warmId!==a.id||!this.ready){
      this.warmId=a.id
      this.ready=fetchSite(a.id,()=>{}).then(data=>new Ground(data)).catch(err=>{
        if(this.warmId===a.id)this.ready=undefined
        throw err
      })
    }
    return this.ready
  }
  private warm(a:Area){
    const current=this.token
    const valid=()=>!this.panel.closed&&this.token===current
    if(this.map.terrain||a.runs>450||(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData)return
    window.setTimeout(()=>{
      if(valid())void this.cached(a).then(t=>{if(valid())this.map.setGround(t,false)}).catch(()=>{})
    },230)
  }
  private async examine(a:Area,line?:SkiLine){
    this.move('trace')
    const task=++this.token
    this.selected=a;this.map.select(a);this.map.areaList([])
    this.map.fit([a],Math.max(.5,a.longest*.0023))
    this.labelled(a.name,this.no3d?'轻量模式 · 点击线路查看':'北向雪道图 · 点击线路查看',['detail','雪场','prev'])
    this.sheet.innerHTML='<p class="p-muted">正在准备线路图…</p>'
    try{
      const terrain=this.map.terrain??await this.cached(a)
      if(this.panel.closed||task!==this.token)return
      this.map.setGround(terrain)
      this.showTrace(line)
    }catch{
      if(task!==this.token)return
      this.sheet.innerHTML='<p class="p-muted">地形暂未载入，先看简图。</p>'+traceBox()+'<button class="p-line" data-map="trace">重试</button>'
      void preview(this.sheet.querySelector<SVGElement>('.a-traces')!,a.id,this.panel.abort.signal)
    }
  }
  private showTrace(line?:SkiLine){
    const g=this.map.terrain
    if(!g)return
    this.halt();this.map.mark()
    this.active=line;this.map.showLine(line)
    if(!line)this.map.fit(g.corners,.33)
    this.sheet.scrollTop=0
    const a=this.selected
    const legend=Object.entries(keyNames).map(([color,name])=>`<span><i style="background:${palette[color as SkiLine['kind']]}"></i>${name}</span>`).join('')
    const action=line?`<section class="a-journey"><button data-map="all-lines" class="a-step">${icon('prev',14)}所有线路</button>
      <h3>${plain(line.key+' '+line.name)}</h3><p>${keyNames[line.kind]} · ${measure(line.length/1000)}</p>
      <div class="p-row"><button class="p-line" data-map="follow">${icon('nav',15)}沿线预览</button>
        ${this.no3d?'':`<a class="p-main" href="${this.panel.portal.launch('play',{resort:a.id,route:line.key})}">${icon('play',14)}${line.kind==='lift'?'乘坐缆车':'滑这条'}</a>`}
      </div><input type="range" aria-label="线路进度" min="0" max="1000" value="0" step="1"><output>0 m</output></section>`:''
    this.sheet.innerHTML=`${action}<div class="a-key">${legend}</div>
      ${this.no3d&&!line?'<p class="a-instruction">当前浏览器无法运行 3D。点选雪道仍可沿线预览。</p>':''}
      <p class="a-instruction">${a.dem?'实测高程网格示意':'轨迹示意'} · 仅供浏览，请勿用于现场导航。</p>
      <div class="a-stop-list">${g.sections.map((s,i)=>`<button data-line="${i}"><i style="background:${palette[s.kind]}"></i>
        <span><b>${plain(s.key+' '+s.name)}</b><small>${keyNames[s.kind]} · ${measure(s.length/1000)}</small></span>${icon('next',14)}</button>`).join('')}</div>`
    if(line)this.seek(0)
  }
  private halt(){
    if(this.follow)cancelAnimationFrame(this.follow)
    this.follow=0
    const b=this.sheet.querySelector('[data-map=follow]')
    if(b)b.innerHTML=icon('nav',15)+'沿线预览'
  }
  private seek(k:number){
    const line=this.active
    if(!line)return
    const points=line.points
    const segments:number[]=[]
    let total=0
    for(let i=1;i<points.length;i++){
      total+=distance(points[i-1],points[i]);segments.push(total)
    }
    const index=segments.findIndex(v=>v>=k*total)
    if(index<0)return
    const prev=segments[index-1]||0
    const t=(k*total-prev)/Math.max(1e-10,segments[index]-prev)
    const a=points[index],b=points[index+1]
    this.map.mark({lat:a.lat+(b.lat-a.lat)*t,lon:a.lon+(b.lon-a.lon)*t})
    this.sheet.querySelector('output')!.textContent=Math.round(line.length*k)+' m'
    this.sheet.querySelector('input')!.value=String(Math.round(k*1000))
  }
  private followTrack(){
    if(this.follow){this.halt();return}
    const start=Number(this.sheet.querySelector('input')!.value)/1000
    const t0=performance.now()-(start>=.999?0:start*12500)
    const play=(time:number)=>{
      const fraction=Math.min(1,Math.max(0,(time-t0)/12500))
      this.seek(fraction)
      if(fraction<1)this.follow=requestAnimationFrame(play)
      else this.halt()
    }
    this.sheet.querySelector('[data-map=follow]')!.innerHTML=icon('pause',15)+'暂停预览'
    this.follow=requestAnimationFrame(play)
  }
  private back(){
    if(this.root.classList.contains('a-big')){this.fullscreen(false);return}
    if(this.mode==='traffic'&&this.transport?.id){this.transport.clear();return}
    if(this.mode==='traffic'||this.mode==='jump'){this.pick(this.selected);return}
    if(this.mode==='trace'){
      if(this.active){this.showTrace();return}
      if(!this.no3d){this.pick(this.selected);return}
    }
    if(this.mode!=='browse'){this.browse();return}
    if(this.path.length){this.path.pop();this.browse();return}
    if(this.filter){this.filter=0;this.browse();return}
    this.panel.portal.close()
  }
  private settings(){
    const box=this.root.querySelector<HTMLElement>('.a-layers')!
    if(!box.hidden){box.hidden=true;return}
    box.hidden=false
    const r=this.map.reference
    const controls=[['satellite','卫星底图'],['borders','区划参考线'],['names','地名']] as const
    box.innerHTML=controls.map(([key,text])=>`<button data-layer="${key}" aria-pressed="${r[key]}">${text}<i>${icon('check',15)}</i></button>`).join('')+
      '<p>区划线经简化，地名在放大后显示。</p>'
  }
  private async share(){
    const link=new URL(location.href)
    const state:Record<string,string|undefined>={}
    if(this.mode==='traffic'){state.traffic='1';state.stop=this.transport?.id}
    if(this.mode==='trace')state.preview='1'
    if(this.mode==='search')state.q=this.search.value
    if(this.mode==='detail')state.focus='1'
    if(['near','cluster','jump'].includes(this.mode)){
      state.lat=this.map.chart.center.lat.toFixed(4)
      state.lon=this.map.chart.center.lon.toFixed(4)
    }
    link.search=url('map',this.selected.id,state)
    link.hash=''
    try{
      await navigator.clipboard.writeText(link.href)
      this.panel.portal.announce('地图链接已复制，发到微信即可打开')
    }catch{
      const box=this.root.querySelector<HTMLElement>('.a-share')!
      const input=box.querySelector('input')!
      box.hidden=false
      input.value=link.href;input.select();input.setSelectionRange(0,input.value.length)
      this.panel.portal.announce('长按链接即可复制')
    }
  }
  private click(b:HTMLButtonElement){
    const d=b.dataset
    if(d.id){const found=this.index.get(d.id);if(found)this.pick(found);return}
    if(d.layer){
      const key=d.layer as 'satellite'|'borders'|'names'
      b.setAttribute('aria-pressed',String(this.map.layers(key)))
      return
    }
    if(d.line!==undefined){this.showTrace(this.map.terrain?.sections[Number(d.line)]);return}
    if(d.filt!==undefined){
      this.filter=Number(d.filt)
      if(this.mode==='search')this.updateQuery()
      else this.browse()
      return
    }
    if(d.path!==undefined){this.path=this.path.slice(0,Number(d.path));this.browse();return}
    if(d.branch!==undefined){this.path.push(this.tags[Number(d.branch)]);this.browse();return}
    if(d.listMore!==undefined){this.limit+=24;this.renderList();return}
    const action=d.map
    if(!action){this.transport?.handle(b);return}
    if(action!=='layers')this.root.querySelector<HTMLElement>('.a-layers')!.hidden=true
    switch(action){
      case 'back':case 'up':this.back();break
      case 'browse':if(this.mode==='browse')this.root.classList.toggle('a-open');else this.browse();break
      case 'world':this.path=[];this.filter=0;this.browse();break
      case 'jump':this.direct();break
      case 'plus':case 'minus':this.map.zoom(action==='plus'?1.85:.54);break
      case 'full':this.fullscreen(!this.root.classList.contains('a-big'));break
      case 'expand':if(!this.moved)this.root.classList.toggle('a-open');break
      case 'layers':this.settings();break
      case 'travel':if(this.mode==='traffic')this.pick(this.selected);else this.travel();break
      case 'station-search':this.travel('',this.search.value);break
      case 'detail':this.pick(this.selected);break
      case 'like':{
        const enabled=toggleFavorite({resort:this.selected.id,name:this.selected.name})
        b.setAttribute('aria-pressed',String(enabled))
        this.panel.portal.announce(enabled?'已加入我的雪季':'已取消收藏')
        break
      }
      case 'fly':this.panel.portal.select(this.selected);break
      case 'trace':void this.examine(this.selected);break
      case 'all-lines':this.showTrace();break
      case 'follow':this.followTrack();break
      case 'share':void this.share();break
      case 'unshare':this.root.querySelector<HTMLElement>('.a-share')!.hidden=true;break
    }
  }
  private attach(){
    this.search.oninput=()=>this.updateQuery()
    this.search.onkeydown=e=>{
      if(e.isComposing)return
      if(e.key==='Enter'){
        e.preventDefault()
        if(this.mode==='traffic')this.sheet.querySelector<HTMLButtonElement>('[data-stop]')?.click()
        else if(this.mode==='search'&&this.list.length)this.pick(this.list[0])
        else if(this.search.value)this.travel('',this.search.value)
      }
    }
    this.root.onclick=e=>{
      const b=(e.target as Element).closest('button')
      if(b&&!b.classList.contains('a-cluster'))this.click(b)
    }
    this.sheet.oninput=e=>{
      const input=e.target
      if(input instanceof HTMLInputElement&&input.type==='range'){this.halt();this.seek(input.valueAsNumber/1000)}
    }
    this.root.onkeydown=e=>{
      if(e.key!=='Escape'||e.defaultPrevented)return
      const layers=this.root.querySelector<HTMLElement>('.a-layers')!
      if(!layers.hidden){layers.hidden=true;e.preventDefault()}
      else if(this.mode!=='browse'||this.path.length||this.root.classList.contains('a-big')){
        this.back();e.preventDefault()
      }
    }
    const grip=this.root.querySelector<HTMLButtonElement>('.a-grip')!
    grip.onpointerdown=e=>{this.moved=false;this.drag=e.clientY;grip.setPointerCapture(e.pointerId)}
    grip.onpointermove=e=>{
      if(!grip.hasPointerCapture(e.pointerId)||this.moved)return
      const dy=e.clientY-this.drag
      if(Math.abs(dy)>18){this.root.classList.toggle('a-open',dy<0);this.moved=true}
    }
    grip.onpointerup=()=>{window.setTimeout(()=>{this.moved=false},60)}
  }
}
