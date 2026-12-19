import { countryName, localize } from '../i18n/core'
import { display } from './geo'
import { loadCatalog, type GlobalArea } from '../global/catalog'
import { stories } from '../data/stories'
import { snapshot } from '../data/exhibits.generated'
import { worldIds } from '../data/series'
import { loadDirectory } from '../data/world-directory'
import { cruise as linked } from '../data/featured'
import { loading, versioned } from '../loading'
import { icon } from './symbols'

/** Counts use the mobile simulation budget. Only featured exhibits have authored
 * tours. The combined board and nine independent NZ simulations are excluded. */
type Counts=[riders:number,carriers:number,aerial:number,guided:number,linked:number,paired:number]
type Motion={date:string;rows:Record<string,Counts>}
type Member={a:GlobalArea;rank:number;motion:Counts;index:string}
const esc=(str:string)=>str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const normal=(v:string)=>v.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f\s·.,_×-]/g,'')
const fmt=(n:number)=>n.toLocaleString('en-US')
const pageSize=36

export async function renderList(root:HTMLElement, cruise:(id:string)=>string){
  const [directory,catalog,lookup]=await Promise.all([loadDirectory(),loadCatalog(),fetch(versioned('/lodge/motion.json')).then(async r=>{
    if(!r.ok)throw Error('名单加载失败')
    return await r.json() as Motion
  })])
  if(lookup.date!==catalog.date||snapshot!==catalog.date)throw Error('名单版本不一致')
  loading(.78,'正在整理雪场名单','核对上山线和连滑路线')
  const q=new URLSearchParams(location.search)
  const compare=catalog.featured
  const areas:Member[]=[]
  const countries=new Map<string,{name:string,count:number}>()
  const positions=new Map(worldIds.map((id,i)=>[id,i]))
  for(const a of catalog.areas){
    const motion=lookup.rows[a.id]
    if(!motion?.[1])continue
    const current=countries.get(a.code)
    if(current)current.count++
    else countries.set(a.code,{name:a.country,count:1})
    const story=stories[a.id],rank=positions.get(a.id)??-1
    const index=normal([a.name,display(a),countryName(a.code,a.country),localize(a.region),a.local,...a.aliases,a.country,a.region,a.city,a.code,a.id,story?.name||'',story?.english||'',story?.region||'',a.id==='w1101207107'?'langshan':''].join(' '))
    areas.push({a,rank:rank<0?Infinity:rank,motion,index})
  }
  areas.sort((x,y)=>x.rank-y.rank||+y.a.named-+x.a.named||y.a.runs-x.a.runs||x.a.name.localeCompare(y.a.name))
  const filters:Record<string,[string,(m:Member)=>boolean]>={
    all:['全部自运行',()=>true],
    aerial:['有空中索道',({motion})=>motion[2]>0],
    paired:['推荐连滑含上山',({a,motion})=>motion[5]>0||directory.has(a.id)],
    large:['达到崇礼双场规模',({a})=>a.runs>=compare.runs&&a.lifts>=compare.lifts],
    exhibit:['专属展播',({rank})=>Number.isFinite(rank)]
  }
  const countryList=[...countries].sort((a,b)=>+(b[0]==='CN')-+(a[0]==='CN')||b[1].count-a[1].count)
  root.innerHTML=`<section class="c-counts">
    <div class="c-kicker"><i></i> <span>爱滑雪么</span> &nbsp; / &nbsp; ${snapshot}</div>
    <h1>地图场区名录</h1>
    <p>下列 ${fmt(areas.length)} 条地图记录包含联票区和子场区。滑手和上山设施可以运行，部分记录缺少完整路线。<a href="?view=world">只看已完成的雪场</a></p>
    <details><summary>统计范围与判断标准</summary>
      <p>全球收录 ${fmt(catalog.areas.length)} 个场区。仅有下滑线的 ${fmt(catalog.areas.length-areas.length)} 个场区未列入。每段线路都经过模拟运动检查，未逐一做微信真机测试。</p>
      <p>上山线包括吊厢、吊椅、魔毯和拖牵等。「推荐连滑含上山」要求推荐路线中有下滑、上山、再次下滑三个环节。「崇礼双场规模」指至少 ${compare.runs} 段雪道和 ${compare.lifts} 条上山线。数量按快照中的独立场区统计，包含未命名片区与共享线路。</p>
    </details>
  </section>
  <div class="c-filters">
    <label>${icon('search',18)}<input type="search" placeholder="搜索雪场、城市、省州或原名" aria-label="搜索雪场" maxlength="80"></label>
    <select aria-label="按国家或地区筛选"><option value="">全球 · ${fmt(areas.length)}</option>${countryList.map(([code,c])=>`<option value="${esc(code)}">${esc(c.name)} · ${c.count}</option>`).join('')}</select>
    <select aria-label="按运行能力筛选">${Object.entries(filters).map(([key,[name]])=>`<option value="${key}">${name}</option>`).join('')}</select>
  </div>
  <div class="c-result-title"><b role="status"></b><button>清除筛选</button></div>
  <div class="c-results"></div><button class="c-next">显示更多 ${icon('down',18)}</button>`
  const input=root.querySelector('input')!, [country,capacity]=Array.from(root.querySelectorAll('select'))
  const count=root.querySelector<HTMLElement>('.c-result-title b')!,clear=root.querySelector<HTMLButtonElement>('.c-result-title button')!
  const results=root.querySelector<HTMLElement>('.c-results')!,next=root.querySelector<HTMLButtonElement>('.c-next')!
  if(countries.has(q.get('country')||''))country.value=q.get('country')!
  if(Object.prototype.hasOwnProperty.call(filters,q.get('filter')||''))capacity.value=q.get('filter')!
  input.value=(q.get('q')||'').slice(0,80)
  let matches:Member[]=[],shown=0
  function row({a,motion,rank}:Member){
    const name=esc(stories[a.id]?.name||display(a)||a.local)
    const sub=esc([...new Set([a.country,a.region,a.city].filter(Boolean))].join(' · '))
    const id=encodeURIComponent(a.id)
    return `<article data-area="${id}">
      <div class="c-summary"><a href="?view=mountain&amp;resort=${id}" aria-description="打开三维地图">
        <small>${sub}</small><h3>${name} ${icon('next',16)}</h3>
        <p>${a.runs} 段雪道 <i></i> ${a.lifts} 条上山线 <i></i> 空中索道 ${motion[2]} 条</p></a>
        <a class="c-auto" href="${directory.has(a.id)?linked(a.id,directory.get(a.id)!.plan).replaceAll('&','&amp;'):cruise(a.id)}" aria-label="${name}自动巡航">${icon('play',13)}巡航</a></div>
      ${Number.isFinite(rank)?`<div class="c-special"><a href="?view=show&amp;resort=${id}&amp;paused=0">${icon('film',15)}自动展播</a>
       <a href="?view=resort&amp;resort=${id}">微缩沙盘</a><a href="?view=plan&amp;resort=${id}">平面图</a></div>`:''}
    </article>`
  }
  function append(){
    const end=Math.min(matches.length,shown+pageSize)
    results.insertAdjacentHTML('beforeend',matches.slice(shown,end).map(row).join(''))
    shown=end
    count.textContent=matches.length?'共 '+fmt(matches.length)+' 个场区 · 已显示 '+fmt(end):'没有匹配的雪场'
    next.hidden=shown>=matches.length
  }
  function render(save=true){
    const terms=input.value.trim().split(/\s+/).map(normal)
    const filter=filters[capacity.value][1]
    matches=areas.filter(m=>(!country.value||m.a.code===country.value)&&filter(m)&&terms.every(t=>m.index.includes(t)))
    shown=0
    results.replaceChildren()
    append()
    clear.hidden=!country.value&&capacity.value==='all'&&!input.value
    if(save){
      const link=new URL(location.href)
      for(const [k,val] of [['country',country.value],['filter',capacity.value==='all'?'':capacity.value],['q',input.value.trim()]]){
        if(val)link.searchParams.set(k,val)
        else link.searchParams.delete(k)
      }
      history.replaceState(null,'',link)
    }
  }
  input.oninput=()=>render()
  country.onchange=capacity.onchange=()=>render()
  clear.onclick=()=>{input.value='';country.value='';capacity.value='all';render()}
  next.onclick=()=>append()
  render(false)
}
