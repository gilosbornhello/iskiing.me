import { byCountry, worldIds } from '../data/series'
import { loadDirectory, type WorldStop } from '../data/world-directory'
import { cruise, carveLink, scene } from '../data/featured'
import { loading, versioned } from '../loading'
import { countryName, explicitLanguage, lang, localize, t } from '../i18n/core'
import { continent, fmt, plain, searchKey } from './geo'
import { icon, type SymbolName } from './symbols'
import './world.css'

const groups=[['AS','亚洲'],['EU','欧洲'],['NA','北美洲'],['SA','南美洲'],['OC','大洋洲'],['AF','非洲']]
const pageSize=24
const title=(s:WorldStop)=>lang==='zh'||lang==='ja'&&s.code==='JP'||lang==='ar'&&s.code==='LB'?localize(s.name):s.english
const photo=(id:string,size='cover')=>versioned('/resorts/'+id+'/'+size+'.webp')
const areaUrl=(view:string,id:string)=>'?view='+view+'&resort='+id

function card(a:WorldStop,n:number){
  const name=plain(title(a)),country=plain(countryName(a.code,a.country))
  const action=(iconName:SymbolName,label:string,link:string)=>`<a href="${plain(link)}" aria-label="${name} · ${t(label)}">${icon(iconName,16)}${t(label)}</a>`
  return `<article class="w-stop" data-area="${a.id}">
    <a class="w-photo" href="${plain(scene('show',a.id))}">
      <picture><source media="(max-width: 590px)" srcset="${photo(a.id,'thumb')}">
        <img width="720" height="450" src="${photo(a.id)}" alt="" decoding="async" loading="${n<3?'eager':'lazy'}"></picture>
      <span class="w-badge">${icon('play',13)} ${t('展播')}</span>
      <span class="w-inset"><span>${icon('pin',14)}${country}</span>
        <b dir="auto">${name}</b></span>
    </a>
    <div class="w-details">
      <span>${icon('route',15)} <bdi>${+a.km.toFixed(1)} km</bdi></span>
      <span>${icon('drop',15)} <bdi>${a.drop} m</bdi></span>
      <span>${icon('cable',15)} ${t('{n} 条上山线',{n:a.lifts})}</span>
    </div>
    <div class="w-actions">
      ${action('route','连滑',cruise(a.id,a.plan))}
      ${action('board','刻滑',carveLink(a.id,a.launch))}
      ${action('cable','环游',areaUrl('loop',a.id))}
      ${action('mountain','沙盘',areaUrl('resort',a.id))}
      ${action('map','雪道图',areaUrl('plan',a.id))}
      ${action('pin','场内地图',areaUrl('mountain',a.id))}
    </div>
  </article>`
}

export async function renderWorld(root:HTMLElement){
  loading(.58,'正在整理雪场名单','按需加载封面，选中后再读取三维地形')
  const list=await loadDirectory()
  const rows=worldIds.map(id=>list.get(id)!)
  const countries=Array.from(byCountry,([code,ids])=>({code,count:ids.length,region:continent(code),
    label:countryName(code,list.get(ids[0])!.country)}))
  const q=new URLSearchParams(location.search)
  const entries=rows.map(a=>({a,terms:searchKey([a.id,a.name,a.english,a.region,a.aliases,a.country,countryName(a.code,a.country),a.code,localize(a.region)].join(' '))}))
  const initialCountry=countries.find(v=>v.code===q.get('country'))
  let region=initialCountry?'':groups.find(([code])=>code===q.get('region'))?.[0]||''
  const groupName=()=>groups.find(([code])=>code===region)?.[1]||''
  const top=initialCountry?list.get(byCountry.get(initialCountry.code)![0])!:list.get('niseko')??rows[0]
  root.classList.add('w-directory')
  root.innerHTML=`<section class="w-hero">
    <img width="720" height="450" src="${photo(top.id)}" fetchpriority="high" alt="">
    <div class="w-banner">
      <div class="c-kicker"><i></i> ${t('全球可玩雪场')}</div>
      <h1>${t('{n} 座雪场',{n:fmt(rows.length)})}</h1>
      <p>${t('覆盖 {n} 个国家和地区，每站都有 18 个镜头。',{n:countries.length})}</p>
      <div class="c-hero-actions"><a class="c-tour" href="?view=show&amp;resort=${worldIds[0]}&amp;speed=2&amp;relay=world">${icon('play',15)} ${t('全球连播')}</a>
        <button type="button" class="w-random">${icon('shuffle',17)} ${t('随机选站')}</button></div>
    </div>
    <a class="w-location" href="${plain(scene('show',top.id))}">${icon('pin',16)} <bdi>${plain(title(top))}</bdi> ${icon('next',13)}</a>
  </section>
  <div class="c-pills w-regions" role="group" aria-label="按洲筛选">
    ${[['','全球'],...groups].map(([key,label])=>`<button data-region="${key}">${t(label)}<small>${fmt(rows.filter(a=>!key||continent(a.code)===label).length)}</small></button>`).join('')}
  </div>
  <div class="c-filters w-filter">
    <label>${icon('search',18)}<input type="search" maxlength="72" placeholder="搜索雪场、地区或外文名" aria-label="搜索雪场"></label>
    <select aria-label="按国家或地区筛选"></select>
    <select aria-label="按体验筛选">
      <option value="">全部体验</option><option value="easy">有初级道</option><option value="hard">有高级道</option>
      <option value="aerial">有空中索道</option><option value="night">有灯光雪道</option><option value="drop">高差 ≥ 500 m</option>
    </select>
  </div>
  <div class="c-result-title w-status"><b role="status"></b><button type="button">清除筛选</button></div>
  <div class="w-shelf"></div>
  <button class="c-next" type="button">显示更多 ${icon('down',16)}</button>
  <details class="w-method"><summary>这些雪场是怎么选的？</summary>
    <a class="w-csv" href="/lodge/resorts.csv" download="iskiing.me-resorts.csv">${icon('route',16)}下载完整名单与直达链接（CSV）</a>
    <p>每座雪场都有独立地形、雪道图和展播。连滑从雪道出发，乘坐上山设施后继续下滑，单板和双板都经过程序测试。连接处为模拟换乘。</p>
    <p>已排除共用雪道的重复场区、万龙云顶合图和新西兰的 9 个模拟场景。里程按地图线段汇总，数字仅供游戏参考。</p>
  </details>`
  const input=root.querySelector('input')!
  const [country,kind]=Array.from(root.querySelectorAll('select'))
  const status=root.querySelector('.w-status b')!,shelf=root.querySelector('.w-shelf')!
  const more=root.querySelector<HTMLButtonElement>('.c-next')!,reset=root.querySelector<HTMLButtonElement>('.w-status button')!
  const random=root.querySelector<HTMLButtonElement>('.w-random')!,tour=root.querySelector<HTMLAnchorElement>('.c-tour')!
  const pills=root.querySelectorAll<HTMLButtonElement>('[data-region]')
  let matches:WorldStop[]=[],shown=0
  function chooseCountries(){
    const allowed=countries.filter(c=>!region||c.region===groupName())
    country.innerHTML=`<option value="">${t('全部国家和地区')}</option>`+allowed.map(c=>`<option value="${c.code}">${plain(c.label)} · ${c.count}</option>`).join('')
    pills.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.region===region)))
  }
  function append(){
    const end=Math.min(matches.length,shown+pageSize)
    shelf.insertAdjacentHTML('beforeend',matches.slice(shown,end).map((m,i)=>card(m,shown+i)).join(''))
    shown=end
    status.textContent=shown?t('找到 {n} 站，已显示 {k} 站',{n:fmt(matches.length),k:fmt(end)}):t('没有匹配的雪场')
    more.hidden=shown>=matches.length
  }
  function filter(save=true){
    const terms=input.value.trim().split(/\s+/).map(searchKey).filter(Boolean)
    const label=groupName()
    matches=entries.filter(({a,terms:index})=>{
      if(label&&label!==continent(a.code)||country.value&&a.code!==country.value)return false
      if(!terms.every(s=>index.includes(s)))return false
      switch(kind.value){
        case 'easy':return a.grades[0]>0
        case 'hard':return a.grades[2]>0
        case 'aerial':return a.aerial>0
        case 'night':return a.lit>0
        case 'drop':return a.drop>=500
      }
      return true
    }).map(item=>item.a)
    const code=country.value
    const relay=code?'world-'+code:'world'
    const ids=byCountry.get(code)||worldIds
    tour.href=scene('show',ids[0])+'&relay='+relay+'&speed=2'
    tour.innerHTML=icon('play',15)+t(code?'本地区连播':'全球连播')
    reset.hidden=!input.value&&!kind.value&&!country.value&&!region
    random.disabled=!matches.length
    shelf.replaceChildren()
    shown=0
    append()
    if(save){
      const dest=new URL(location.href)
      for(const [key,val] of [['region',region],['country',code],['kind',kind.value],['q',input.value.trim()]]){
        if(val)dest.searchParams.set(key,val)
        else dest.searchParams.delete(key)
      }
      history.replaceState(null,'',dest)
    }
  }
  chooseCountries()
  if(initialCountry)country.value=initialCountry.code
  if(Array.from(kind.options).some(o=>o.value===q.get('kind')))kind.value=q.get('kind')!
  input.value=(q.get('q')||'').slice(0,72)
  input.oninput=country.onchange=kind.onchange=()=>filter()
  pills.forEach(b=>b.onclick=()=>{region=b.dataset.region!;chooseCountries();filter()})
  reset.onclick=()=>{region='';chooseCountries();input.value='';kind.value='';filter();input.focus()}
  random.onclick=()=>{if(matches.length)location.assign(scene('show',matches[Math.floor(Math.random()*matches.length)].id)+(explicitLanguage?'&lang='+lang:''))}
  more.onclick=()=>{
    const before=shown
    append()
    shelf.querySelectorAll<HTMLAnchorElement>('.w-photo')[before]?.focus({preventScroll:true})
  }
  filter(false)
}
