import { byCountry } from '../data/series'
import { countryName, lang, localize, register, t } from '../i18n/core'
import { loadTable } from '../i18n/tables'
import completed from '../data/completed.json'
import { productTitle } from '../brand'
import './style.css'
import { enableMusic, getMusic, stamps, readLocal, toggleMusic, writeLocal } from '../account'
import { loading } from '../loading'
import { Orbit } from './orbit'
import { continent, display, featured, fmt, home, plain, preset, resolve, url, journeyStops, type Geo, type Area } from './geo'
import { brand, icon, type SymbolName } from './symbols'

export interface Portal {
  area:Area
  select(area:Area,flight?:boolean,next?:'challenge'):void
  open(view:string,settings?:Record<string,string>):void
  close():void
  announce(text:string):void
  refresh():void
  gear():string
  launch(mode?:'play'|'race',opts?:Record<string,string|number|undefined>):string
  settings:URLSearchParams
}
const tileData=[
  ['expedition','环球巡游','收集雪场印章','globe','tour'],
  ['planner','全山连滑','跨道换乘，自选路线','route','lift'],
  ['challenge','旗门冲刺','500 米 · 挑战 8 道旗门','flag','gate'],
  ['trials','精选试滑','12 处雪景 · 6 个动作','stars','jump']
] as const
function tool(act:string,svg:SymbolName,title:string){
  return `<button class="e-btn" data-action="${act}" type="button" title="${title}" aria-label="${title}">${icon(svg,21)}</button>`
}
const heading={
  zh:'<em>爱</em>滑雪么',en:'<em>Ski</em> the world',ja:'<em>世界</em>を滑ろう',
  es:'<em>Esquía</em> por el mundo',ar:'<em>تزلّج</em> حول العالم'
}
const regionLinks=[['中国','CN'],['日本','JP'],['欧洲','EU','欧洲'],['北美','NA','北美洲'],['新西兰','NZ']].map(([label,code,group])=>{
  const count=group?Array.from(byCountry).reduce((n,[c,ids])=>n+(continent(c)===group?ids.length:0),0):byCountry.get(code)?.length||0
  return `<a href="?view=world&amp;${group?'region':'country'}=${code}">${label}<small>${count}</small></a>`
}).join('')
function welcomePage(){
  return `<div class="e-page">
    <section class="e-hero" aria-label="地球与雪场">
      <div class="e-sky"><canvas class="o-stars"></canvas><canvas class="o-earth" aria-hidden="true"></canvas></div>
      <div class="o-target" role="button" tabindex="0" aria-label="拖动地球改变方向，点击选择附近雪场，按方向键旋转"></div>
      <div class="orbits"><button class="o-pin" type="button"></button></div>
      <header class="e-header e-wrap">
        <a href="?view=earth" class="e-logo" aria-label="iskiing.me，爱滑雪么首页">${brand()}</a>
        <nav class="e-nav" aria-label="主导航">
          <button data-action="home" aria-current="page">探索地球</button>
          <button data-section="map">雪场地图</button>
          <button data-section="expedition">环球巡游</button>
          <button data-section="cinema">雪景影厅</button>
        </nav>
        <div class="e-tools">
          <div data-lang-slot></div>
          <button data-section="search" class="e-search" aria-label="搜索雪场">${icon('search',19)}<span>搜索雪场</span><kbd>/</kbd></button>
          <button data-section="map" aria-label="全球雪场地图" class="e-btn e-map-short">${icon('layers',21)}</button>
          ${tool('audio','music','背景音乐')}
          <button class="e-account" data-section="passport" aria-label="我的雪季">${icon('passport',21)}<span>我的雪季</span></button>
        </div>
      </header>
      <div class="e-copy e-wrap">
        <div class="e-heading"><div class="e-sup"><i></i>${lang==='en'?'ISKIING.ME':'SKI THE WORLD'}</div>
          <h1>${heading[lang]}</h1>
          <a href="?view=world" class="e-facts" aria-description="已完成的独立雪场">
            <span><b>${completed.countries}</b> 国家和地区</span>
            <span><b>${fmt(completed.total)}</b> 座可玩雪场</span>
            <span><b>${fmt(completed.runs)}</b> 段雪道</span>
          </a>
        </div>
        <div class="e-start">
          <div class="e-choice">
            <button data-section="search" class="e-pick">${icon('pin',20)}<span></span>${icon('down',16)}</button>
            <button data-action="shuffle" class="e-swap">${icon('shuffle',18)}换一站</button>
          </div>
          <div class="e-ctas">
            <a class="e-primary" data-go="ski">${icon('play',19)}即刻开滑</a>
            <button class="e-secondary" data-section="map">${icon('globe',21)}探索地图</button>
          </div>
        </div>
      </div>
      <div class="o-controls">
        ${tool('orbit','pause','暂停地球')}
        ${tool('night','night','切换夜景')}
        ${tool('locate','focus','定位雪场')}
      </div>
      <div class="o-hint">${icon('drag',16)} 拖动地球 · 点击探索</div>
    </section>
    <section class="e-discover e-wrap" aria-label="更多玩法">
      <div class="e-subhead">
        <h2>更多玩法</h2>
        <a class="e-china-entry" href="?view=world">${icon('mountain',18)}可玩雪场</a>
        <button class="e-screen" data-section="cinema">${icon('film',17)}雪景影厅</button>
        <button data-section="guide">${icon('help',17)}玩法指南</button>
      </div>
      <nav class="e-regions" aria-label="按地区看可玩雪场">${regionLinks}</nav>
      <div class="e-tiles">
        ${tileData.map(([id,label,desc,symbol,src])=>`
          <a class="e-tile e-${src}" ${id==='planner'?'data-go="planner"':'data-section="'+id+'" href="?view='+id+'"'}>
            <div class="e-thumbnail"></div>
            <div class="e-caption"><b>${label}</b><small>${desc}</small></div>
            <i>${icon(symbol,19)}</i>
          </a>`).join('')}
      </div>
    </section>
    <footer class="e-footer e-wrap">
      <a href="/global/credits.html">© OpenStreetMap 贡献者 · OpenSkiMap</a><span>·</span><a href="/planet/credits.txt">NASA 地球影像</a>
      <button data-section="guide" data-part="data">资料与说明</button>
      <a href="?view=china">雪场精选</a>
      <a href="?view=resort&amp;resort=yunding">云顶微缩模型 ${icon('external',13)}</a>
    </footer>
    <div id="e-toast" role="status"></div>
    <div id="e-layer"></div>
  </div>`
}

export async function welcome(view:string){
  const root=document.getElementById('exhibit')!
  const initial=new URLSearchParams(location.search)
  const requested=initial.get('resort')||readLocal('lastArea')||home.id
  let choice=preset(requested)??home
  let revision=0,timer=0,menu=0
  const preferred=initial.get('gear')
  if(preferred==='board'||preferred==='skis')writeLocal('gear',preferred)
  const sky=initial.get('snow')==='1'?'snow':initial.get('time')
  if(sky&&['day','sunset','snow','night'].includes(sky))writeLocal('weather',sky)
  const title=localize(productTitle)
  const orig=document.getElementById('loader')!
  if(view==='earth')loading(.8,'正在准备雪场入口',window.snowLaunch?.saving?'已切换轻量图层':'可随时选择雪场，高清图层会在后台更新')
  document.body.dataset.app='earth'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content','#050e20')
  document.title=title
  root.setAttribute('aria-label',productTitle)
  let layer:{close:()=>void,ready:Promise<void>}|undefined
  let opener:HTMLElement|null=null
  let current='earth'
  function text(message:string){
    const bar=document.getElementById('e-toast')!
    bar.textContent=message
    bar.classList.add('on')
    clearTimeout(timer);timer=window.setTimeout(()=>bar.classList.remove('on'),2650)
  }
  const portal:Portal={
    area:choice,
    settings:initial,
    gear(){return readLocal('gear')==='skis'?'skis':'board'},
    launch(mode='play',opts={}){
      const time=readLocal('weather')
      const climate=time==='snow'?{snow:1,time:'day'}:time==='sunset'||time==='night'?{time}:{time:'day'}
      return url(mode,this.area.id,{gear:this.gear(),...climate,paused:mode==='play'?0:undefined,...opts})
    },
    select(a,flight=true,next){
      revision++
      this.area=choice=a
      writeLocal('lastArea',a.id)
      if(next){orbit?.center(a,false);this.open(next);this.refresh();return}
      if(current!=='earth')this.close()
      startOrbit().center(a,flight)
      this.refresh()
      if(current==='earth')window.history.replaceState({view:'earth'},'',url('earth',a.id))
    },
    open(name,settings={}){
      const next=url(name,this.area.id,settings)
      if(current==='earth')window.history.pushState({view:name,inside:true},'',next)
      else window.history.replaceState({view:name,inside:!!window.history.state?.inside},'',next)
      void show(name)
    },
    close(){
      if(current==='earth')return
      // Only pop an entry we created. A forwarded panel may be the first
      // page in WeChat, where going back would close the web view.
      if(window.history.state?.inside&&window.history.length>1){
        window.history.back()
        return
      }
      window.history.replaceState({view:'earth'},'',url('earth',this.area.id))
      closeLayer()
    },
    announce:text,
    refresh(){
      const a=this.area
      const pick=root.querySelector<HTMLElement>('.e-pick span')!
      const country=countryName(a.code,a.country),name=display(a)
      pick.innerHTML='<span>'+plain(country)+' · </span><bdi>'+plain(name)+'</bdi>'
      pick.title=country+' · '+name
      pick.parentElement!.setAttribute('aria-label',pick.title)
      root.querySelector<HTMLAnchorElement>('[data-go=ski]')!.href=this.launch(readLocal('mode')==='race'?'race':'play')
      root.querySelector<HTMLAnchorElement>('[data-go=planner]')!.href=url('mountain',a.id,{gear:this.gear(),planner:1})
      const completed=stamps()
      root.querySelector('.e-tour small')!.textContent=t('{n} 站已打卡',{n:journeyStops.filter(r=>completed.has(r.id)).length+' / '+journeyStops.length})
      for(const music of root.querySelectorAll<HTMLButtonElement>('[data-action=audio]')){
      music.setAttribute('aria-pressed',String(getMusic()))
      music.title=getMusic()?'关闭背景音乐':'开启背景音乐'
      music.innerHTML=icon(getMusic()?'music':'mute',21)
      }
    }
  }
  function setCovered(covered:boolean){
    for(const part of root.querySelectorAll<HTMLElement>('.e-hero,.e-discover,.e-footer')){
      part.inert=covered
      if(covered)part.setAttribute('aria-hidden','true')
      else part.removeAttribute('aria-hidden')
    }
  }
  function closeLayer(){
    setCovered(false)
    menu++
    layer?.close()
    layer=undefined
    current='earth'
    root.querySelector('#e-layer')!.replaceChildren()
    document.body.dataset.view=current
    delete document.body.dataset.panel
    document.title=title
    startOrbit().suspend(false)
    portal.refresh()
    opener?.focus({preventScroll:true})
    opener=null
  }
  let guideLoaded=false
  async function show(page:string){
    if(page==='earth'){closeLayer();return}
    if(!layer&&!opener)opener=document.activeElement as HTMLElement
    setCovered(true)
    layer?.close();layer=undefined
    current=page
    const token=++menu
    portal.settings=new URLSearchParams(location.search)
    orbit?.suspend(true)
    document.body.dataset.panel=page
    const node=root.querySelector<HTMLElement>('#e-layer')!
    node.innerHTML='<div class="e-wait" role="status">正在打开…</div>'
    try{
      const [{showPanel},guide]=await Promise.all([import('./panel'),
        page==='guide'&&lang!=='zh'&&!guideLoaded?loadTable('guide',lang):undefined])
      if(guide&&!guideLoaded){register(guide);guideLoaded=true}
      if(token!==menu)return
      layer=showPanel(node,page,portal)
      portal.refresh()
      await layer.ready
      if(token!==menu)return
      document.body.dataset.view=page
    }catch(error){
      if(token!==menu)return
      console.error(error)
      node.innerHTML='<div class="e-wait">资源暂时无法读取 <button data-action="retry">重试</button> <button data-action="dismiss">返回</button></div>'
    }
  }
  root.insertAdjacentHTML('beforeend',welcomePage())
  for(const el of [...root.children])if(!el.classList.contains('e-page')&&el!==orig)el.remove()
  const hero=root.querySelector<HTMLElement>('.e-hero')!
  const explore=(p:Geo)=>portal.open('map',{lat:p.lat.toFixed(3),lon:p.lon.toFixed(3)})
  let orbit:Orbit|undefined
  // A direct link to the map, guide or passport needs no WebGL context or
  // sky imagery. Create it the first time the visitor actually sees home.
  function startOrbit(){
    if(!orbit){
      root.querySelector('.e-page')!.classList.remove('e-sleep')
      orbit=new Orbit(hero,choice,a=>portal.select(a),()=>{location.href=url('mountain',choice.id)},explore)
      state()
    }
    return orbit
  }
  const pause=hero.querySelector<HTMLButtonElement>('[data-action=orbit]')!
  function state(){
    if(!orbit)return
    pause.innerHTML=icon(orbit.stopped?'play':'pause',16)
    pause.title=orbit.stopped?'转动地球':'暂停地球'
    pause.setAttribute('aria-label',pause.title)
  }
  if(view==='earth')startOrbit()
  else root.querySelector('.e-page')!.classList.add('e-sleep')
  enableMusic()
  portal.refresh()
  root.addEventListener('click',ev=>{
    const node=(ev.target as Element).closest<HTMLElement>('[data-section],[data-action]')
    if(!node||ev.defaultPrevented||ev.metaKey||ev.ctrlKey||ev.altKey||ev.shiftKey)return
    if(node.dataset.section){
      ev.preventDefault()
      portal.open(node.dataset.section,node.dataset.part?{part:node.dataset.part}:current==='challenge'&&node.dataset.section==='search'?{back:'challenge'}:{})
      return
    }
    switch(node.dataset.action){
      case 'audio': text(toggleMusic()?'背景音乐已开启':'背景音乐已关闭');portal.refresh();break
      case 'orbit':startOrbit().switchPause();state();break
      case 'night':{
        const night=startOrbit().switchNight()
        node.innerHTML=icon(night?'day':'night',19)
        node.setAttribute('aria-pressed',String(night))
        break
      }
      case 'locate':case 'home':startOrbit().center(choice);break
      case 'shuffle':{
        const stamped=stamps()
        let pool=journeyStops.filter(a=>a.id!==choice.id&&!stamped.has(a.id))
        if(!pool.length)pool=featured.filter(a=>a.id!==choice.id)
        const n=pool[Math.floor(Math.random()*pool.length)]
        portal.select(n)
        break
      }
      case 'retry':void show(current);break
      case 'dismiss':portal.close();break
    }
  })
  document.addEventListener('keydown',e=>{
    if(e.code==='Slash'&&current==='earth'&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();portal.open('search')}
    if(e.key==='Escape'&&current!=='earth'&&!e.defaultPrevented){e.preventDefault();portal.close()}
  })
  window.addEventListener('popstate',()=>{
    const params=new URLSearchParams(location.search)
    const page=params.get('view')||'earth'
    if(page==='earth'&&current!=='earth'){
      window.history.replaceState({view:'earth'},'',url('earth',choice.id))
    }
    void show(page)
  })
  window.addEventListener('pageshow',()=>portal.refresh())
  window.addEventListener('storage',()=>portal.refresh())
  document.body.dataset.view='earth'
  // The challenge takes a snapshot of the selected mountain. On a shared link
  // outside the curated set, wait for that ID instead of racing the catalog.
  const defer=view==='challenge'&&!preset(requested)
  const firstPage=view!=='earth'&&!defer?show(view):Promise.resolve()
  if(view==='earth')orig.hidden=true
  if(!preset(requested)){
    try{
      const a=await resolve(requested)
      if(a&&!revision){portal.area=choice=a;orbit?.center(a,false);portal.refresh()}
      else if(!a)text('没有找到这座雪场，已定位到崇礼')
    }catch{text('目录暂不可用，可直接体验精选雪场')}
  }
  if(defer&&!revision)await show(view)
  await firstPage
  if(view==='earth')await startOrbit().ready
  loading(1,'可以出发了','')
  orig.hidden=true
  document.body.dataset.ready='true'
}
