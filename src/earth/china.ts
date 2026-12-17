import { pageTitle } from '../brand'
import './china.css'
import { china } from '../data/china'
import { exhibits, snapshot } from '../data/exhibits.generated'
import { modelIds } from '../data/series'
import { loading, versioned } from '../loading'
import { brand, icon } from './symbols'

const single=modelIds.filter(id=>id!=='chongli')
const groups=['全部','崇礼','吉林','新疆','黑龙江']
const url=(view:string,id:string)=>'?view='+view+'&amp;resort='+id+'&amp;paused=0'
const photo=(id:string)=>versioned('/resorts/'+id+'/cover.webp')
export function cruise(id:string){
  const code=exhibits[id]?.plan
  return url('play',id)+'&amp;auto=1'+(code?'&amp;route='+encodeURIComponent(code.split('~')[0])+'&amp;plan='+encodeURIComponent(code):'')
}

function card(id:string,index:number){
  const info=china[id], record=exhibits[id]
  return `<article data-area="${id}">
    <a class="c-frame" href="${url('show',id)}" aria-description="循环播放 18 个镜头">
      <picture><source media="(max-width: 560px)" srcset="${versioned('/resorts/'+id+'/thumb.webp')}">
        <img src="${photo(id)}" alt="" width="720" height="450" loading="${index<4?'eager':'lazy'}" decoding="async">
      </picture>
      <span class="c-play">${icon('play',13)}<span>自动展播</span></span>
      <div class="c-caption"><small>${info.region}</small><h3>${info.name}</h3>
      <p>${record.runs} 段雪道<i></i>${record.lifts} 条上山线</p></div>
    </a>
    <div class="c-actions">
      <a href="${url('resort',id)}" aria-label="${info.name}三维沙盘">${icon('mountain',16)}沙盘</a>
      <a href="${url('loop',id)}" aria-label="${info.name}自动上下山环游">${icon('cable',16)}环游</a>
      <a href="${cruise(id)}" aria-label="${info.name}自动连滑，可接管">${icon('route',16)}连滑</a>
    </div>
  </article>`
}

function renderGallery(root:HTMLElement){
  const total=(k:'runs'|'lifts')=>single.reduce((n,id)=>n+exhibits[id][k],0)
  const group=(area:string)=>single.filter(id=>area===groups[0]||china[id].region.includes(area))
  const select=new URLSearchParams(location.search).get('region')||''
  const initial=groups.includes(select)?select:groups[0]
  root.innerHTML=`<section class="c-cover">
    <img alt="" src="${photo('chongli')}" fetchpriority="high" width="720" height="450">
    <div><div class="c-kicker"><i></i> 爱滑雪么 &nbsp; / &nbsp; CHINA</div>
      <h1>中国微缩雪场</h1><p>${single.length} 座雪场　${total('runs')} 段雪道　${total('lifts')} 条上山线</p>
      <a class="c-tour" href="${url('show','chongli')}">${icon('play',15)} 万龙 × 云顶双场展播</a>
    </div>
  </section>
  <div class="c-pills" role="group" aria-label="按雪区筛选">${groups.map(name=>`<button data-area-filter="${name}">${name}<small>${group(name).length}</small></button>`).join('')}</div>
  <div class="c-guide"><h2>选一座雪场</h2><p>点封面看 18 个镜头循环展播。选「环游」坐缆车上山、跟滑下山。选「连滑」可随时接管。</p></div>
  <section class="c-shelf" aria-live="polite" aria-label="独立雪场"></section>
  <div class="c-more"><a href="?view=resort&amp;resort=yunding">${icon('mountain',20)}云顶经典沙盘 ${icon('next',17)}</a>
    <a href="?view=resort&amp;resort=chongli">${icon('layers',20)}万龙云顶合图 ${icon('next',17)}</a>
    <a href="?view=running&amp;country=CN">${icon('list',20)}中国自运行名单 ${icon('next',17)}</a></div>`
  const shelf=root.querySelector<HTMLElement>('.c-shelf')!
  const buttons=root.querySelectorAll<HTMLButtonElement>('[data-area-filter]')
  function filter(value:string,save=false){
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.areaFilter===value)))
    shelf.innerHTML=group(value).map(card).join('')
    if(save){
      const link=new URL(location.href)
      if(value===groups[0])link.searchParams.delete('region')
      else link.searchParams.set('region',value)
      history.replaceState(null,'',link)
    }
  }
  buttons.forEach(button=>button.onclick=()=>filter(button.dataset.areaFilter!,true))
  filter(initial)
}

export async function collection(running:boolean){
  const root=document.getElementById('exhibit')!,loader=document.getElementById('loader')!
  const title=running?'自运行雪场名单':'中国微缩雪场'
  document.title=pageTitle(title)
  document.body.dataset.app='collection'
  document.body.dataset.view=running?'running':'china'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content','#071524')
  root.setAttribute('aria-label',title)
  const hub=document.createElement('div')
  hub.className='c-hub'
  for(const el of Array.from(root.children))if(el!==loader)el.remove()
  root.append(hub)
  hub.innerHTML=`<header class="c-top"><a href="?view=earth" aria-label="iskiing.me，返回爱滑雪么首页">${brand()}</a>
    <nav aria-label="雪场图鉴"><a href="?view=china" ${running?'':'aria-current="page"'}>中国精选</a><a href="?view=running" ${running?'aria-current="page"':''}>全球名单</a></nav>
  </header><div class="c-body"></div>
  <footer>模拟运行，不代表现场开放状态。雪道按地图分段统计，合图不重复计数。<br>
    ${snapshot} 线路快照　<a href="/global/credits.html">OpenSkiData · © OpenStreetMap 贡献者</a>
  </footer>`
  const body=hub.querySelector<HTMLElement>('.c-body')!
  if(running){
    const { renderList }=await import('./running')
    await renderList(body,cruise)
  }else renderGallery(body)
  loading(1,'雪场已就绪','')
  loader.hidden=true
  document.body.dataset.ready='true'
}
