import { pageTitle, wordmark } from '../brand'
import '../styles/sheet.css'
import '../styles/viewer-locales.css'
import { asset } from '../data/assets'
import { levels, itemLevel, liftType, isLift, resort, quality, type Level } from '../data/resorts'
import { lang, localize, t as tr } from '../i18n/core'
import { display, lineTitle, escapeText, searchKey, fold } from './labels'
import { ink, type Trace } from '../scene/sheet'
import { loadMap, mountain, panZoom } from './cartography'
import { mark } from './chrome'
import { icon } from './icons'

const fmt=(m:number)=>Math.round(m).toLocaleString('en-US')
const dist=({item,length}:Trace)=>fmt(isLift(item)?length:(item.modelLength??length))
const link=()=>'?resort='+resort.id
function row(t:Trace){
  const {item,key}=t
  const note=isLift(item)?'':item.source==='estimated'?(resort.simulation?'模拟':'推定'):item.source==='partial'?'局部':''
  return `<button class="sheet-row" data-trace="${key}" aria-pressed="false">
    <b dir="ltr">${item.id}</b><span>${display(item.name)}</span>${note?' <em>'+tr(note)+'</em>':''}<i>${dist(t)}</i>
  </button>`
}
function columns(traces:Trace[]){
  const routes=traces.filter(t=>isLift(t.item)||t.item.source!=='practice')
  const block=(level:Level)=>{
    const group=routes.filter(t=>itemLevel(t.item)===level)
    const n=group.length
    if(!n)return ''
    return `<section class="sheet-list ${level}" style="--ink-route:${ink[level]}">
      <h3>${mark(level)}${level==='park'?'竞技路线':level==='lift'?(resort.id==='yunding'?'主索道':resort.simulation==='air'?'模拟航线':'上山线'):levels[level].title+'道'}<span>${n}</span></h3>
      ${group.map(row).join('')}</section>`
  }
  const extra=traces.filter(t=>!isLift(t.item)&&t.item.source==='practice')
  const practice=extra.length?`<section class="sheet-list" style="--ink-route:${ink.intermediate}">
    <h3>${mark('intermediate')}练习坡<span>${extra.length}</span></h3>${extra.map(row).join('')}</section>`:''
  return `<div>${block('easy')+block('intermediate')+block('lift')}</div>
    <div>${block('advanced')+block('park')+practice}
      <aside class="sheet-note"><h3>读图说明</h3>
        ${resort.id==='yunding'?`<p>虚线为推定走向，方框为索道站点。6K、6L 仅绘已知连接段。ZP 是练习坡代号。</p>
        <p>6 处赛场按赛时布局复原，追逐分双板和单板。部分线路共用坡面。现场请以雪场标识和公告为准。</p>`:resort.simulation?`<p>${[tr('虚线为模拟滑线。'),tr(resort.simulation==='air'?'飞行路线和起降点均为游戏设计。':'拖牵线路来自开放地图。'),tr('请勿用于实地导航。')].join(lang==='zh'||lang==='ja'?'':' ')}</p>`:`<p>方框表示上山线两端。编号按本图编排，对应地形和雪道均为模拟。</p><p>未标难度的线路按中级着色。部分雪道由多段组成，开放情况请以现场为准。</p>`}
      </aside>
    </div>`
}
const credit=`<footer class="sheet-license">
  <p>线路 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · ODbL 1.0
    <span class="screen-only">　/　</span><a class="screen-only" href="${asset('/credits.txt')}" download="credits.txt">数据与许可</a></p>
  <p lang="en">produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p></footer>`

function readout(trace?:Trace){
  if(!trace)return `<div><strong>${resort.simulation?'模拟滑线 · 仅供游戏':'按编号对照线路'}</strong>
    <p>点编号或名称查看线路。放大地图可看更多细节。</p></div>
    <button id="reveal-lines">看线路表 ${icon('down',16)}</button>`
  const {item,key,path}=trace
  const lift=isLift(item)
  const note=lift?liftType(item):levels[item.level].title+' · '+(resort.simulation?'模拟滑线':quality[item.source])
  const drop=lift?item.loop[path.length-1][1]-item.loop[0][1]:item.top-item.bottom
  const title=lineTitle(item)
  const name=lift||title.startsWith(key)?title:key+' '+title
  return `<div><strong>${mark(itemLevel(item))} ${escapeText(name)}</strong>
    <p>${display(note)}</p><p>${tr('模型 {length} m　·　落差 {drop} m',{length:dist(trace),drop:fmt(drop)})}</p></div>
    <div class="flat-jumps">
      <button id="unselect">全部线路</button>
      <a href="${link()}&amp;route=${key}">3D 定位 ${icon('right',14)}</a>
    </div>`
}

export async function openTrailMap(reduced=false){
  const data=await loadMap()
  const {traces}=data
  const query=new URLSearchParams(location.search)
  const root=document.getElementById('exhibit')!
  document.title=localize(pageTitle(localize(resort.name)+' · '+tr('雪道全图')))
  document.body.dataset.view='plan'
  root.setAttribute('aria-label',tr('{name}雪道全图',{name:localize(resort.name)}))
  root.innerHTML=`<article class="sheet">
    <header class="sheet-head">
      <a class="sheet-brand" href="${link()}" aria-label="iskiing.me 三维雪场">
        <img src="${asset('/mountain.svg')}" width="35" height="33" alt="">${wordmark()}
      </a>
      <h1>${display(resort.name)}<span>雪道全图</span></h1>
      <div class="sheet-tools">
        ${import.meta.env.MODE==='miniature'?'':'<div data-lang-slot></div>'}
        <a href="${link()}" aria-label="三维沙盘">${icon('box',18)}<span>${tr('三维沙盘')}</span><span class="sheet-model-short">${tr('沙盘')}</span></a>
        <button id="print-map">${icon('print',17)}打印</button>
      </div>
      <span class="print-stamp">${resort.region}　 /　${resort.english.toUpperCase()}</span>
    </header>
    <div class="sheet-main">
      <figure class="sheet-plot">
        ${mountain(data)}
        <div class="sheet-zoom" role="group" aria-label="地图缩放">
          <button data-zoom="in" aria-label="放大地图">${icon('plus')}</button>
          <button data-zoom="out" aria-label="缩小地图">${icon('minus')}</button>
          <button data-zoom="reset" aria-label="重置地图">${icon('reset',17)}</button>
        </div>
      </figure>
      <section class="directory">
        <div class="sheet-active" aria-live="polite">${readout()}</div>
        <div class="sheet-overview">
          <h2>线路索引</h2><span>模型长度　 /　米</span>
        </div>
        ${traces.length>32?'<input class="sheet-search" type="search" aria-label="搜索编号或路线名" placeholder="搜索编号或路线名"><p class="sheet-no-result" hidden>没有匹配的线路，试试更短的名称。</p>':''}
        <div class="sheet-columns">${columns(traces)}</div>
        ${resort.id==='yunding'?credit:'<footer class="sheet-license">'+tr('© OpenStreetMap 贡献者')+' · ODbL 1.0　<a href="/global/credits.html">地形及线路来源</a></footer>'}
      </section>
    </div>
  </article>`
  if(reduced){
    const note=document.createElement('p')
    note.className='map-fallback'
    note.textContent=tr('设备暂时不支持三维显示，已开启可缩放的雪道图。点线路查看落差和长度。')
    const head=root.querySelector('.sheet-head')!
    head.after(note)
    root.classList.add('flat-device')
    const brand=root.querySelector('.sheet-brand')
    brand?.removeAttribute('href')
    brand?.removeAttribute('aria-label')
  }
  const svg=root.querySelector<SVGSVGElement>('#flat-map')!
  const card=root.querySelector<HTMLElement>('.sheet-active')!
  const dir=root.querySelector<HTMLElement>('.directory')!
  const items=[...root.querySelectorAll<HTMLElement|SVGElement>('[data-trace]')]
  let selected=''
  const rows=[...dir.querySelectorAll<HTMLButtonElement>('.sheet-row')]
  const groups=[...dir.querySelectorAll<HTMLElement>('.sheet-list')]
  const find=dir.querySelector<HTMLInputElement>('.sheet-search')
  const names=find?new Map(traces.map(trace=>[trace.key,searchKey(trace.item)])):null
  if(find&&names)find.oninput=()=>{
    const q=fold(find.value)
    for(const row of rows)row.hidden=!!q&&!((names.get(row.dataset.trace!)??'').includes(q)||fold(row.dataset.trace+' '+row.textContent).includes(q))
    for(const group of groups)group.hidden=!group.querySelector('.sheet-row:not([hidden])')
    dir.querySelector<HTMLElement>('.sheet-no-result')!.hidden=groups.some(group=>!group.hidden)
  }
  const byLine=new Map<string,(HTMLElement|SVGElement)[]>()
  for(const el of items){
    const id=el.dataset.trace!
    if(!byLine.has(id))byLine.set(id,[])
    byLine.get(id)!.push(el)
  }
  let focus=''
  const paint=(key:string)=>{
    if(focus===key)return
    svg.classList.toggle('focused',!!key)
    for(const el of byLine.get(focus)??[])el.classList.remove('is-current')
    for(const el of byLine.get(key)??[])el.classList.add('is-current')
    focus=key
  }
  const select=(key:string,fromList=false)=>{
    const match=traces.find(t=>t.key===key)
    const last=selected
    selected=match?.key??''
    paint(selected)
    for(const group of [last,selected])for(const el of byLine.get(group)??[])if(el.matches('button')){
      el.setAttribute('aria-pressed',String(group===selected))
      if(el.hidden&&find&&group===selected){find.value='';find.dispatchEvent(new Event('input'))}
    }
    card.innerHTML=readout(match)
    if(match&&fromList)zoom.fit(match)
    if(getComputedStyle(dir).overflowY==='visible'){
      if(fromList)root.scrollTop=0
    }else if(match&&!fromList){
      const row=dir.querySelector<HTMLElement>('[data-trace="'+selected+'"]')!
      const rect=row.getBoundingClientRect()
      if(rect.top<card.getBoundingClientRect().bottom||rect.bottom>dir.getBoundingClientRect().bottom-8)
        dir.scrollTop+=rect.top-dir.getBoundingClientRect().top-dir.clientHeight/2
    }
  }
  const zoom=panZoom(svg,key=>select(key))
  root.addEventListener('click',e=>{
    const el=(e.target as Element).closest('button')
    if(!el)return
    if(el.dataset.zoom)zoom.adjust(el.dataset.zoom)
    if(el.id==='print-map')window.print()
    if(el.id==='unselect')select('')
    if(el.id==='reveal-lines')root.querySelector('.sheet-overview')?.scrollIntoView()
    if(el.dataset.trace)select(el.dataset.trace,true)
  })
  const track=(e:Event)=>{
    if(!matchMedia('(hover:hover)').matches)return
    const row=(e.target as Element).closest<HTMLElement>('.sheet-row')
    paint(row?.dataset.trace??selected)
  }
  const group=root.querySelector('.sheet-columns')!
  group.addEventListener('pointerover',track)
  group.addEventListener('pointerleave',()=>paint(selected))
  document.addEventListener('keydown',e=>{
    if(e.target===find||e.target instanceof HTMLSelectElement)return
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='Escape')select('')
    if(e.key==='+'||e.key==='=')zoom.adjust('in')
    if(e.key==='-')zoom.adjust('out')
  })
  select(query.get('route')||'')
  document.body.dataset.ready='true'
}
