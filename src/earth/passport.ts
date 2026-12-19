import { favorites, history, readLocal, stamps, toggleFavorite, writeLocal, type RunResult } from '../account'
import { gearNames, medalNames, modes, suitColours, suitNames, validSuit } from '../ride/types'
import { findArea, loadCatalog, type GlobalCatalog } from '../global/catalog'
import { continent, facts, fmt, journeyStops, measure, plain, preset, url } from './geo'
import { totals, type Totals } from './season'
import { icon, type SymbolName } from './symbols'
import type { Surface } from './panel'
import type { Portal } from './index'

const skyChoices=[['day','晴天'],['sunset','夕照'],['night','夜滑'],['snow','飘雪']] as const
function choices(field:string,label:string,rows:readonly (readonly [string,string,SymbolName?])[],value:string){
  return `<div class="p-choices"><h3>${label}</h3><div class="p-pills" role="group" aria-label="${label}">${
    rows.map(([id,name,glyph])=>`<button data-pref="${field}" value="${id}" aria-pressed="${id===value}">${glyph?icon(glyph,17):''}${name}</button>`).join('')}</div></div>`
}
function preferences(p:Portal,mode=false){
  const gear=choices('gear','滑行装备',[['board','单板','board'],['skis','双板','skis']],p.gear())
  const play=choices('mode','滑行方式',[['play','自由滑'],['race','旗门挑战']],readLocal('mode')==='race'?'race':'play')
  const weather=readLocal('weather')
  const sky=choices('weather','模拟天气',skyChoices.map(([k,v])=>[k,v,k]),
    skyChoices.find(([k])=>k===weather)?.[0]||'day')
  return `<section class="p-prefs">${gear}${mode?play:''}${sky}</section>`
}
function setPreference(p:Portal,button:HTMLButtonElement){
  const key=button.dataset.pref!
  const stored=writeLocal(key,button.value)
  for(const el of button.parentElement!.querySelectorAll<HTMLButtonElement>('button')){
    const active=el===button
    el.setAttribute('aria-pressed',String(active))
    if(key==='suit')el.innerHTML=active?icon('check',21):''
  }
  p.refresh()
  if(!stored)p.announce('本次页面中生效。浏览器未允许保存偏好。')
}
function badges(t:Totals){
  const items:[SymbolName,string,number,number,string][]=[
    ['mountain','第一滑',t.full,1,'次完整下滑'],['stars','飞行员',t.tricks,5,'个腾空动作'],
    ['cable','连线达人',t.lifts,3,'次上山'],['world','环游世界',t.countries,3,'个国家和地区']
  ]
  return `<section><h3>我的徽章</h3><div class="p-badges">${items.map(([glyph,label,n,target,unit])=>`
    <div class="${n>=target?'earned':''}" title="${target} ${unit}">
      ${icon(glyph,26)}<b>${label}</b><small>${n>=target?'已获得':Math.min(n,target)+' / '+target}</small>
    </div>`).join('')}</div>
    <p class="p-note">滑完一趟、完成 5 个动作、搭乘 3 次缆车、在 3 个国家或地区滑行，就能依次解锁对应的徽章。</p></section>`
}
function pass(t:Totals){
  return `<section class="p-pass">
    <div class="p-series">iskiing.me<span>/</span>模拟滑行护照 ${icon('passport',25)}</div>
    <p class="p-distance">${(t.distance/1000).toFixed(2)} <small>km</small></p>
    <p>${t.countries} 个国家和地区　·　${t.visits} 座雪场　·　${t.full} 趟完整下滑</p>
    <div class="p-stats"><span><b>${fmt(Math.round(t.drop))}</b>累计落差 m</span>
    <span><b>${fmt(t.lifts)}</b>上山次数</span><span><b>${fmt(t.score)}</b>滑行积分</span></div></section>
    <div class="p-links">
      <button data-section="expedition">${icon('passport',23)}<span>环球巡游<small>${t.stopCount} / ${journeyStops.length} 站已打卡</small></span></button>
      <button data-section="challenge">${icon('flag',22)}<span>旗门冲刺<small>${t.races.size} 站完赛 · ${t.gold} 金牌</small></span></button>
    </div>`
}
function savedPlaces(){
  const items=favorites()
  return `<h3>我的收藏 <span>${items.length}</span></h3>
    ${items.length?`<div class="p-rows">${items.map((f,i)=>`<div>
      <a href="${url('mountain',f.resort,{route:f.route})}">${icon(f.route?'route':'mountain',21)}
        <span>${plain(f.routeName||f.route||f.name)}<small>${f.route?plain(f.name):'查看雪场'}</small></span></a>
      <button class="p-icon" data-remove="${i}" aria-label="取消收藏 ${plain(f.routeName||f.name)}">${icon('heart',18)}</button>
    </div>`).join('')}</div>`:'<p class="p-muted">进入雪场，点爱心收藏雪场或喜欢的雪道。</p>'}`
}
function displayLog(r:RunResult,name:string){
  const date=new Date(r.at)
  const line=r.lifts?'搭乘缆车':r.mode==='race'?r.complete?medalNames[r.medal]+' · '+r.gates+'/8 门':'旗门训练':r.complete?'完整下滑':'区间滑行'
  return `<div><a href="${url('mountain',r.resort,{route:r.route})}">
    ${icon(r.lifts?'cable':r.mode==='race'?'flag':r.gear)}
    <span>${plain(name)} · ${plain(r.routeName||r.route)}<small>${date.getMonth()+1}/${date.getDate()} · ${line}${r.distance?' · '+gearNames[r.gear]+' · '+Math.round(r.distance)+' m · '+fmt(r.score)+' 积分':''}</small></span>${icon('next',16)}</a></div>`
}
export function passport(panel:Surface){
  const {el,portal:p}=panel
  let catalog:GlobalCatalog|undefined
  const rows=history()
  const lookup=(id:string)=>preset(id)??(catalog?findArea(catalog,id):undefined)
  const suit=readLocal('suit')
  const palette:string[]=[...suitColours]
  if(validSuit(suit)&&!palette.includes(suit))palette.push(suit)
  const full=panel.page==='passport'
  let showing=6
  function report(){
    const t=totals(rows,lookup)
    el.querySelector('.p-summary')!.innerHTML=pass(t)
    el.querySelector('.p-rewards')!.innerHTML=badges(t)
    const record=el.querySelector('.p-recent')!
    record.innerHTML=`<h3>最近滑行 <span>${rows.length}</span></h3>${rows.length?`
      <div class="p-rows">${rows.slice(0,showing).map(r=>displayLog(r,r.resort==='yunding'?'云顶微缩':lookup(r.resort)?.name||r.resort)).join('')}</div>
      ${showing<rows.length?'<button class="p-more" data-more>查看更多 '+icon('down',16)+'</button>':''}`:
      '<p class="p-muted">完成第一趟滑行后，里程和成绩会出现在这里。</p>'}`
  }
  el.innerHTML=`<div class="p-content p-log">
    ${full?'<div class="p-summary"></div>':''}
    ${panel.page!=='favorites'?`${preferences(p,true)}
    <section class="p-suit"><h3>我的雪服</h3><div class="p-colors">${palette.map((c,i)=>`
      <button style="--swatch:${c}" aria-label="${suitNames[i]||'自选色'}" data-pref="suit" value="${c}" aria-pressed="${c===(suit||palette[0])}">
        ${c===(suit||palette[0])?icon('check',21):''}</button>`).join('')}</div></section>`:''}
    ${full?'<div class="p-rewards"></div>':''}
    ${panel.page!=='preferences'?`<section class="p-saved">${savedPlaces()}</section>`:''}
    ${full?'<section class="p-recent"></section>':''}
    <p class="p-note">偏好、收藏和最近 3,000 段滑行保存在当前浏览器。清除网站数据后记录也会消失。</p>
    <a data-ski class="p-main"></a></div>`
  function update(){
    const mode=readLocal('mode')==='race'?'race':'play'
    const link=el.querySelector<HTMLAnchorElement>('[data-ski]')!
    link.href=p.launch(mode)
    link.innerHTML=icon('play',16)+plain(p.area.name)+' · '+modes[mode]
  }
  if(full){
    report()
    if(rows.some(r=>!lookup(r.resort)))void loadCatalog().then(c=>{
      if(!panel.closed){catalog=c;report()}
    }).catch(()=>p.announce('目录暂时不可用，部分雪场信息待补充'))
  }
  update()
  el.onclick=e=>{
    const b=(e.target as Element).closest('button')
    if(!b)return
    if(b.dataset.pref){setPreference(p,b);update()}
    if(b.hasAttribute('data-more')){showing+=15;report()}
    if(b.hasAttribute('data-remove')){
      const item=favorites()[Number(b.dataset.remove)]
      if(item){toggleFavorite(item);el.querySelector('.p-saved')!.innerHTML=savedPlaces();p.announce('已取消收藏')}
    }
  }
}
const difficulty:Record<string,string>={novice:'初级',easy:'初级',intermediate:'中级',advanced:'高级',expert:'专家'}
export function expedition(panel:Surface){
  const {portal:p,el}=panel
  const earned=stamps()
  const n=journeyStops.filter(r=>earned.has(r.id)).length
  let selected=journeyStops.findIndex(r=>r.id===p.area.id)
  if(selected===-1||earned.has(journeyStops[selected].id))selected=Math.max(0,journeyStops.findIndex(r=>!earned.has(r.id)))
  let region='全部'
  const regions=['全部',...new Set(journeyStops.map(r=>continent(r.code)))]
  function draw(){
    const a=journeyStops[selected],leg=facts.stops[selected]
    const has=earned.has(a.id)
    el.innerHTML=`<div class="p-content p-travel">
      <section class="p-journal"><div><h3>环球巡游护照</h3>
        <p>在每一站滑完一条雪道或一场旗门赛，收集当地的雪印。</p></div>
        <span><b>${n}</b> / ${journeyStops.length} 站</span>
        <progress aria-label="巡游进度" max="${journeyStops.length}" value="${n}"></progress></section>
      <div class="p-tabs" aria-label="按大洲选站">${regions.map(name=>`<button data-region="${name}" aria-pressed="${name===region}">${name}</button>`).join('')}</div>
      <div class="p-stations">${journeyStops.map((area,i)=>{
        if(region!=='全部'&&continent(area.code)!==region)return ''
        const done=earned.has(area.id)
        return `<button data-stop="${i}" aria-pressed="${i===selected}" class="${done?'stamped':''}">
          <i>${done?icon('badge',22):String(i+1).padStart(2,'0')}</i>
          <span><small>${plain(area.country)}${done?' · 已打卡':''}</small><b>${plain(area.name)}</b></span></button>`
      }).join('')}</div>
      <div class="p-destination">
        <div class="p-run"><span><small>${has?'再次出发':'第 '+(selected+1)+' 站'} · ${plain(a.country)}</small>
        <b>${plain(a.name)}</b></span><button class="p-line" data-fly>${icon('globe',16)}地球定位</button></div>
        <p>${plain(leg.name)} · ${difficulty[leg.level]||'未分级'} · ${measure(leg.length/1000)}</p>
        ${preferences(p)}
        <div class="p-row"><a class="p-line" href="${url('mountain',a.id,{route:leg.route})}">${icon('map',18)}雪场地图</a>
          <a class="p-main" data-ride href="${p.launch('play',{resort:a.id,route:leg.route})}">${icon('play',15)}${has?'再滑一次':'从山顶出发'}</a></div>
      </div>
    </div>`
    const stations=el.querySelector<HTMLElement>('.p-stations')!
    const selectedStop=stations.querySelector<HTMLElement>('[aria-pressed=true]')!
    const offset=selectedStop.getBoundingClientRect().top-stations.getBoundingClientRect().top
    if(offset+selectedStop.offsetHeight>stations.clientHeight){
      stations.scrollTop=Math.max(0,offset-(stations.clientHeight-selectedStop.clientHeight)/2)
    }
    const choice=el.querySelector<HTMLElement>('.p-tabs [aria-pressed=true]')!
    if(choice.offsetLeft>choice.parentElement!.clientWidth-50)choice.parentElement!.scrollLeft=choice.offsetLeft-90
  }
  el.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b)return
    if(b.dataset.pref){
      setPreference(p,b)
      const s=facts.stops[selected]
      el.querySelector<HTMLAnchorElement>('[data-ride]')!.href=p.launch('play',{resort:s.id,route:s.route})
    }else if(b.dataset.region){
      region=b.dataset.region
      if(region!=='全部'&&continent(journeyStops[selected].code)!==region)selected=journeyStops.findIndex(r=>continent(r.code)===region)
      draw()
      panel.focus('.p-tabs [aria-pressed=true]')
    }else if(b.hasAttribute('data-stop')){
      selected=Number(b.dataset.stop)
      draw()
      panel.focus('.p-stations [aria-pressed=true]')
      el.querySelector('.p-destination')!.scrollIntoView({block:'nearest'})
    }else if(b.hasAttribute('data-fly'))p.select(journeyStops[selected])
  }
  draw()
}
export function challenge(panel:Surface){
  const {el,portal:p}=panel
  const a=p.area
  const {races}=totals(history(),preset)
  const best=races.get(a.id)
  el.innerHTML=`<div class="p-content p-travel">
    <section class="p-race"><small>SLALOM　/　08</small>
      <h3>${plain(a.name)}</h3><p>${a.longest<500?'短道多圈赛':'500 米计时赛'} · 8 道旗门</p></section>
    <div class="p-podium">${[['bronze','铜牌',4],['silver','银牌',6],['gold','金牌',8]].map(([k,title,n])=>
      `<div class="${k}">${icon('medal',27)}<b>${title}</b><small>穿过 ${n} 门</small></div>`).join('')}</div>
    <p class="p-explain">在每组同色旗杆之间滑过，连续过门和速度都有加分。短雪道会自动分圈，起点会显示实际赛程。</p>
    ${best?`<div class="p-best">${icon('flag',18)}本站最佳　${best.gates} / 8 门 · ${fmt(best.score)} 积分 · ${best.duration.toFixed(2)} s</div>`:''}
    ${preferences(p)}
    <div class="p-row"><button class="p-line" data-section="search">${icon('search',17)}换雪场</button>
      <a class="p-main" data-race href="${p.launch('race')}">${icon('play',16)}前往起点</a></div>
    ${races.size?`<section><h3>各站最佳成绩</h3><div class="p-rows">${[...races.values()].map(r=>displayLog(r,preset(r.resort)?.name||r.resort)).join('')}</div></section>`:''}
  </div>`
  el.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b?.dataset.pref)return
    setPreference(p,b)
    el.querySelector<HTMLAnchorElement>('[data-race]')!.href=p.launch('race')
  }
}
