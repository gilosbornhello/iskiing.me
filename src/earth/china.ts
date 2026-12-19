import { localize } from '../i18n/core'
import { pageTitle } from '../brand'
import './china.css'
import { stories } from '../data/stories'
import { exhibits, snapshot } from '../data/exhibits.generated'
import { additions,collections,galleryLink,placeLink } from '../data/series'
import { loading, versioned } from '../loading'
import { brand, icon } from './symbols'

import {sections,ranking,nzKm,scene,cruise as automatic,carveLink,relayLink} from '../data/featured'

const north=['r11082908','r11082909','r11082910','nz-tukino','w339468206']
const url=(view:string,id:string)=>scene(view,id).replaceAll('&','&amp;')
const photo=(id:string)=>versioned('/resorts/'+id+'/cover.webp')
const normalize=(q:string)=>q.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\s·.,_×-]/g,'')
const query=new URLSearchParams(location.search)
const requested=query.get('zone')||'JP'
const zone=query.get('view')==='china'?'CN':Object.keys(sections).includes(requested)?requested:'JP'
const [region,english,divisions]=sections[zone]
const ids=collections[zone]
const heading=zone==='CN'?'中国微缩雪场':region+'雪场精选'
const cover=zone==='CN'?'chongli':ids[0]
const gallery=(key:string)=>galleryLink(collections[key][0]).replaceAll('&','&amp;')

const cruise=(id:string)=>automatic(id,exhibits[id]?.plan).replaceAll('&','&amp;')

function card(id:string,index:number){
  const info=stories[id], record=exhibits[id]
  const n=ids.indexOf(id),air=record.simulation==='air'
  const ascent=air?'模拟飞行':record.lifts+' 条上山线'
  const order=air?icon('flight',15):String(n+1).padStart(2,'0')
  const length=zone==='NZ'?nzKm[n]:+record.km.toFixed(1)
  const carve=carveLink(id).replaceAll('&','&amp;')
  return `<article data-area="${id}">
    <a class="c-frame" href="${url('show',id)}" aria-description="循环播放 18 个镜头">
      <picture><source media="(max-width: 560px)" srcset="${versioned('/resorts/'+id+'/thumb.webp')}">
        <img src="${photo(id)}" alt="" width="720" height="450" loading="${index<4?'eager':'lazy'}" decoding="async">
      </picture>
      <span class="c-index">${order}</span>
      <span class="c-play">${icon('play',13)}<span>展播</span></span>
      <div class="c-caption"><small>${info.region}</small><h3>${info.name}</h3>
      <p>${air?'直升机<i></i>模拟雪线':length+' km<i></i>'+(record.simulation?'模拟雪线':record.runs+' 段雪道')}</p></div>
    </a>
    <div class="c-blurb"><span lang="en">${info.english}</span><p>${info.title}</p></div>
    <div class="c-actions">
      <a href="${url('resort',id)}" aria-label="${info.name}三维沙盘">${icon('mountain',16)}沙盘</a>
      <a href="${url('loop',id)}" aria-label="${info.name}自动上下山环游">${icon(air?'flight':'cable',16)}环游</a>
      <a href="${cruise(id)}" aria-label="${info.name}自动连滑，可接管">${icon('route',16)}连滑</a>
      <a href="${carve}" aria-label="${info.name}女生单板刻滑">${icon('board',16)}刻滑</a>
    </div>
    <div class="c-links">
      <a class="c-atlas" href="?view=plan&amp;resort=${id}" aria-label="${info.name}雪道图 ${ascent}">${icon('map',15)}雪道图<span>${ascent}</span></a>
      <a class="c-places" href="${placeLink(id).replaceAll('&','&amp;')}" aria-label="${info.name}地点与站点">${icon('pin',15)}地点</a>
    </div>
  </article>`
}

function matches(id:string,key:string){
  const place=stories[id].region
  switch(key){
    case '全部': return true
    case '新增': return additions.includes(id)
    case '东北': return /青森|岩手|福岛|山形/.test(place)
    case '南岛': return !north.includes(id)&&exhibits[id].simulation!=='air'
    case '北岛': return north.includes(id)
    case '仅地面提升': return !exhibits[id].aerial&&exhibits[id].simulation!=='air'
    case '直升机': return exhibits[id].simulation==='air'
    default: return place.includes(key)
  }
}

function notes(){
  if(zone==='NZ')return `24 座雪场按 <a target="_blank" rel="noopener" href="${ranking}">Skiresort 雪道里程</a> 排列，卡片标注名录里程。其中汉默温泉、图基诺、阿瓦基诺保留拖牵线路，滑线依山体设计。末尾 6 处为独立的模拟直升机滑雪区，不参与里程排名。`
  if(zone==='CN')return '保留首批 13 座，新增 38 座。万龙与密苑云顶也可切换为一张联滑图，统计只计算单场。'
  return localize('按本站收录的下坡线总里程选取并排序，采用地图分段，交叠线可能重复计算。')+(zone==='EU'?localize('包含大型联票区，区域内各山谷未必能直接滑通。'):'')+localize('顺序仅用于站内浏览。')
}

function renderGallery(root:HTMLElement){
  const groups=['全部',...divisions]
  const total=(k:'runs'|'lifts')=>ids.reduce((n,id)=>n+exhibits[id][k],0).toLocaleString('en-US')
  const group=(value:string)=>ids.filter(id=>matches(id,value))
  const selected=query.get('region')||''
  let current=groups.includes(selected)?selected:groups[0]
  root.innerHTML=`<nav class="c-regions" aria-label="精选地区">${Object.entries(sections).map(([key,[title]])=>`<a href="${gallery(key)}" ${key===zone?'aria-current="page"':''}>${title}<small>${collections[key].length}</small></a>`).join('')}</nav>
  <section class="c-cover">
    <img alt="" src="${photo(cover)}" fetchpriority="high" width="720" height="450">
    <div><div class="c-kicker"><i></i> <span>爱滑雪么</span> &nbsp; / &nbsp; ${english.toUpperCase()}</div>
      <h1>${heading}</h1><p>${zone==='NZ'?'24 座雪场　6 处模拟直升机滑雪区':ids.length+' 座雪场　'+total('runs')+' 段雪道　'+total('lifts')+' 条上山线'}</p>
      <div class="c-hero-actions"><a class="c-tour" href="${relayLink(zone).replaceAll('&','&amp;')}">${icon('play',15)} ${region}连播</a>
      ${zone==='CN'?`<a href="${url('show','chongli')}">万龙 × 云顶 ${icon('next',16)}</a>`:`<a href="${cruise(ids[0])}">从${stories[ids[0]].name}开滑 ${icon('next',16)}</a>`}</div>
    </div>
  </section>
  <div class="c-select">
  <div class="c-pills" role="group" aria-label="按雪区筛选">${groups.map(name=>`<button data-area-filter="${name}">${name==='东北'?'东北地区':name}<small>${group(name).length}</small></button>`).join('')}</div>
  <label>${icon('search',17)}<input type="search" placeholder="搜${region}雪场、地区或外文名" aria-label="搜索${region}精选雪场"></label></div>
  <div class="c-guide"><h2>选一座雪场</h2><p>点封面看 18 个镜头。环游自动上下山，连滑和单板刻滑可随时接管。</p>
    <a class="c-print" href="/featured.pdf">${icon('map',16)} 141 站图鉴 · PDF</a></div>
  <p class="c-method">${notes()}</p>
  <section class="c-shelf" aria-label="独立雪场"></section>
  <div class="c-empty" hidden>没有匹配的雪场。<button type="button">清除筛选</button></div>
  <div class="c-more">${zone==='CN'?`<a href="?view=resort&amp;resort=yunding">${icon('mountain',20)}云顶经典沙盘 ${icon('next',17)}</a>
    <a href="?view=resort&amp;resort=chongli">${icon('layers',20)}万龙云顶合图 ${icon('next',17)}</a>`:`<a href="${gallery('CN')}">${icon('mountain',20)}中国 51 座雪场</a>`}
    <a href="?view=running${['CN','JP','NZ'].includes(zone)?'&amp;country='+zone:''}">${icon('list',20)}自运行名单 ${icon('next',17)}</a></div>`
  const shelf=root.querySelector<HTMLElement>('.c-shelf')!
  const empty=root.querySelector<HTMLElement>('.c-empty')!
  const input=root.querySelector<HTMLInputElement>('input')!
  const buttons=root.querySelectorAll<HTMLButtonElement>('[data-area-filter]')
  const status=root.querySelector('h2')!
  status.setAttribute('aria-live','polite')
  input.value=query.get('q')||''
  function filter(save=false){
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.areaFilter===current)))
    const term=normalize(input.value).replace(/(?:滑雪场|滑雪度假区)$/,'')
    const list=group(current).filter(id=>{
      const {name,english,title,region}=stories[id]
      return !term||normalize([id,name,english,title,region,localize(name),localize(title),localize(region),exhibits[id].search].join(' ')).includes(term)
    })
    shelf.innerHTML=list.map(card).join('')
    empty.hidden=list.length>0
    status.textContent=term||current!=='全部'?'找到 '+list.length+' 站':'选一座雪场'
    if(save){
      const link=new URL(location.href)
      for(const [key,value] of [['region',current==='全部'?'':current],['q',input.value]]){
        if(value)link.searchParams.set(key,value)
        else link.searchParams.delete(key)
      }
      history.replaceState(null,'',link)
    }
  }
  buttons.forEach(button=>button.onclick=()=>{current=button.dataset.areaFilter!;filter(true)})
  input.oninput=()=>filter(true)
  empty.querySelector('button')!.onclick=()=>{input.value='';current='全部';filter(true);input.focus()}
  filter()
}

export async function collection(view:string){
  const running=view==='running', world=view==='world'
  const root=document.getElementById('exhibit')!,loader=document.getElementById('loader')!
  const title=world?'全球可玩雪场':running?'自运行雪场名单':heading
  document.title=pageTitle(title)
  document.body.dataset.app='collection'
  document.body.dataset.view=view
  document.querySelector('meta[name=theme-color]')?.setAttribute('content','#071524')
  root.setAttribute('aria-label',title)
  const hub=document.createElement('div')
  hub.className='c-hub'
  for(const el of Array.from(root.children))if(el!==loader)el.remove()
  root.append(hub)
  hub.innerHTML=`<header class="c-top"><a href="?view=earth" aria-label="iskiing.me，返回爱滑雪么首页">${brand()}</a>
    <nav aria-label="雪场图鉴"><a href="?view=world" ${world?'aria-current="page"':''}>可玩雪场</a><a href="${gallery(zone)}" ${running||world?'':'aria-current="page"'}>雪场精选</a><a href="?view=running" ${running?'aria-current="page"':''}>地图名录</a></nav>
    <div data-lang-slot></div>
  </header><div class="c-body"></div>
  <footer>模拟运行，不代表现场开放状态。地图和模拟线路不能用于实地导航。<br>
    ${snapshot} 线路快照　<a href="/global/credits.html">OpenSkiData · © OpenStreetMap 贡献者</a>
  </footer>`
  const body=hub.querySelector<HTMLElement>('.c-body')!
  if(world){
    const {renderWorld}=await import('./world')
    await renderWorld(body)
  }else if(running){
    const { renderList }=await import('./running')
    await renderList(body,cruise)
  }else renderGallery(body)
  loading(1,'雪场已就绪','')
  loader.hidden=true
  document.body.dataset.ready='true'
}
