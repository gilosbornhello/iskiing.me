import './directory.css'
import { loading } from '../loading'
import { stories } from '../data/stories'
import { hasModel } from '../data/series'
import { loadCatalog, loadScenarios, previewLines, type GlobalCatalog } from '../global/catalog'
import { favorites, history as records } from '../account'
import { city, featured, fmt, plain, preset, url, type Area } from './geo'
import type { Surface } from './panel'
import { accepts, filters, indexCatalog, searchAreas } from './regions'
import { icon } from './symbols'

export const quickStops=['chongli','hemu','beidahu','niseko','hakuba','trois-vallees','zermatt','whistler','cardrona','dolomiti'].map(k=>preset(k)!)
export function pills(active=0){
  return `<div class="p-tabs a-filters" aria-label="筛选雪场">${filters.map((k,i)=>`<button data-filt="${i}" aria-pressed="${i===active}">${k}</button>`).join('')}</div>`
}
export function queryField(value='',text='搜雪场、地区或外文名'){
  return `<div class="a-field">${icon('search',19)}<input type="search" maxlength="72" inputmode="search" autocapitalize="off" autocomplete="off" spellcheck="false"
    value="${plain(value)}" placeholder="${text}" aria-label="${text}"></div>`
}
export function traceBox(){
  return '<svg viewBox="0 0 320 180" role="img" aria-label="北向雪道示意图" class="a-traces" fill="none" stroke-linejoin="round" stroke-linecap="round"></svg>'
}
export async function preview(svg:SVGElement,id:string,signal?:AbortSignal){
  try{
    const rows=await previewLines(id,signal)
    if(signal?.aborted||!svg.isConnected)return
    const colors={easy:'#00876d',intermediate:'#1766d9',advanced:'#1e3958',unknown:'#8558ac',lift:'#b9672a'}
    svg.innerHTML=Object.entries(colors).map(([k,color])=>{
      const path=rows.filter(r=>r.kind===k).map(r=>'M'+r.points.map(([x,y])=>x+' '+y).join('L')).join('')
      return path?`<path stroke="${color}" stroke-width="${k==='lift'?1.3:2.15}" d="${path}" ${k==='lift'?'stroke-dasharray="4 4"':''}/>`:''
    }).join('')
  }catch{if(svg.isConnected)svg.setAttribute('aria-label','线路缩略图暂缺')}
}
export function drawRows(target:HTMLElement,list:Area[],count:number,direct=false,active?:AbortSignal){
  const visible=list.slice(0,count)
  const shortcut=direct?'选中':'查看'
  target.innerHTML=`<div class="a-results">${visible.map(a=>`<div class="a-result">
    <button class="a-result-link" data-id="${a.id}" title="${shortcut}${plain(a.name)}">
      <span class="a-run-symbol">${icon('mountain',20)}</span>
      <span><b>${plain(stories[a.id]?.name||a.name)}</b><small>${plain(stories[a.id]?.region||city(a))}</small>
        <small>${a.simulation?(a.simulation==='air'?'模拟飞行':'拖牵上山')+' · '+a.runs+' 条模拟雪线':fmt(a.runs)+' 段雪道　'+a.km.toFixed(1)+' km　'+(a.lifts?fmt(a.lifts)+' 条上山线':'上山线待补')}</small></span>
    </button>
    ${direct&&hasModel(a.id)?`<a class="p-icon a-show" aria-label="展播${plain(stories[a.id]?.name||a.name)}" title="循环展播" href="${url('show',a.id,{paused:0})}">${icon('play',17)}</a>`:''}
    <a aria-label="进入${plain(a.name)}三维地图" title="进入三维雪场" class="p-icon" href="${url('mountain',a.id)}">${icon(direct?'map':'external',18)}</a></div>`).join('')}</div>`
  if(!visible.length)target.innerHTML='<p class="p-muted">没有匹配的雪场，可以换个名称或取消筛选。</p>'
  if(count<list.length)target.insertAdjacentHTML('beforeend',`<button class="p-more" data-list-more>再看 ${Math.min(24,list.length-count)} 座 ${icon('down',16)}</button>`)
  if(direct&&visible.length&&visible.length<=4&&active){
    visible.forEach((a,i)=>{
      const container=target.querySelectorAll<HTMLElement>('.a-run-symbol')[i]
      container.innerHTML=traceBox()
      void preview(container.querySelector('svg')!,a.id,active)
    })
  }
}
function search(panel:Surface){
  const {el,portal:p,abort}=panel
  let catalog:GlobalCatalog|undefined
  let extras:Area[]=[]
  let all=new Map(featured.map(a=>[a.id,a]))
  let filter=0,limit=24
  let matches:Area[]=[]
  const recent=[...new Set([...favorites().map(f=>f.resort),...records().map(r=>r.resort)])].slice(0,6)
  el.innerHTML=`<div class="a-query">${queryField(p.settings.get('q')||'')}${pills()}</div>
    <div class="a-find"><div class="a-recent"></div>
    <div class="a-amount"><strong role="status"></strong><button data-section="map">${icon('globe',16)}全球地图</button></div>
    <div class="a-list"></div>
    <p class="p-note">点名字在地球上选中。橙色按钮播放雪场展播，地图按钮进入三维雪场。模拟场景单独列出，不计入地图统计。</p></div>`
  const input=el.querySelector('input')!
  const results=el.querySelector<HTMLElement>('.a-list')!
  const label=el.querySelector<HTMLElement>('[role=status]')!
  const recentBox=el.querySelector<HTMLElement>('.a-recent')!
  function update(reset=true){
    const q=input.value.trim()
    if(reset){limit=24;el.scrollTop=0}
    const pool=!q&&!filter?quickStops:catalog?[catalog.featured,...catalog.areas]:featured
    matches=searchAreas((q?[...pool,...extras]:pool).filter(a=>accepts(a,filter)),q)
    const combined=matches.some(a=>a.id==='chongli')
    const simulations=matches.filter(a=>a.simulation).length
    const count=matches.length-Number(combined)-simulations
    const note=(combined?' + 崇礼联滑区':'')+(simulations?' + '+simulations+' 个模拟场景':'')
    label.textContent=!q&&!filter?'热门雪场':simulations&&!combined&&!count?simulations+' 个模拟场景':(catalog?'':'精选 · ')+fmt(count)+' 条场区记录'+note
    const byId=recent.map(id=>all.get(id)||preset(id)).filter((a):a is Area=>!!a)
    recentBox.innerHTML=!q&&!filter&&byId.length?`<h3>最近与收藏</h3><div class="p-tabs">${byId.map(a=>`<button data-id="${a.id}">${plain(a.name)}</button>`).join('')}</div>`:''
    drawRows(results,matches,limit,true,abort.signal)
  }
  const choose=(a:Area)=>{
    p.select(a,true,p.settings.get('back')==='challenge'?'challenge':undefined)
  }
  el.onclick=e=>{
    const b=(e.target as Element).closest('button')
    if(!b)return
    if(b.dataset.id){const a=all.get(b.dataset.id);if(a)choose(a)}
    if(b.hasAttribute('data-filt')){
      filter=Number(b.dataset.filt)
      for(const tag of el.querySelectorAll('[data-filt]'))tag.setAttribute('aria-pressed',String(tag===b))
      update()
    }
    if(b.hasAttribute('data-list-more')){limit+=24;update(false)}
  }
  input.oninput=()=>update()
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&matches.length){e.preventDefault();choose(matches[0])}
  }
  update()
  if(matchMedia('(pointer:fine)').matches)panel.focus('input')
  return Promise.all([loadCatalog(),loadScenarios().catch(()=>[])]).then(([c,extra])=>{
    if(panel.closed)return
    catalog=c
    all=indexCatalog(c)
    extras=extra
    for(const a of extra)all.set(a.id,a)
    update(false)
  }).catch(()=>{if(!panel.closed)p.announce('完整目录暂未载入，仍可搜索精选雪场')})
}
export async function directory(panel:Surface){
  if(panel.page==='search')return search(panel)
  panel.busy('正在展开全球雪场分布图')
  const [{AtlasMap},catalog]=await Promise.all([import('./map'),loadCatalog()])
  if(!panel.closed){
    loading(.79,'正在标记雪场和地区','可搜索 '+fmt(catalog.areas.length)+' 条场区记录')
    const atlas=new AtlasMap(panel,catalog)
    await atlas.initial()
    await new Promise<void>(done=>requestAnimationFrame(()=>done()))
  }
}
