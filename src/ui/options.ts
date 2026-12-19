import { versioned } from '../loading'
import { t, direction, lang } from '../i18n/core'
import { display } from './labels'
import { villageIds, galleryLink, placeLink } from '../data/series'
import { asset } from '../data/assets'
import { icon, type Glyph } from './icons'
import { $, action, button } from './chrome'
import { resort, resorts, isPublic, type Atlas } from '../data/resorts'
import type { TimeOfDay } from '../scene/world'

export const times: Record<TimeOfDay, [string, Glyph]> = {
  day: ['日间','sun'], sunset: ['黄昏','sunset'], night: ['夜场','moon'],
}

/** Keep the source links from the resort definition, including PDF page
 * numbers. Translators can move a link with the words it refers to. */
function sources(){
  if(lang==='zh')return resort.sources
  return resort.sources.replace(/<p>(.*?)<\/p>/g,(_,body:string)=>{
    const links:Record<string,string>={}
    let n=0
    const key=body.replace(/<a [^>]+>[^<]+<\/a>/g,(link:string)=>{
      const slot='a'+(++n)
      links[slot]=link
      return '{'+slot+'}'
    })
    return '<p>'+t(key,links)+'</p>'
  })
}
const about=()=>resort.id!=='yunding'?`
  <section class="source-text">
    <h3>${display(resort.name)} · ${t('线路与地形')}</h3>
    ${resort.sources}
    <h3>三维沙盘</h3>
    <p>${t('按 1∶{scale} 展示。远景会放大人物与吊具，可在图层中恢复原比例。林木、夜景、滑手和上山设施均为模拟。',{scale:resort.scale})}
    ${t(villageIds.includes(resort.id)?'部分建筑按公开地图轮廓绘制，高度与外观为示意。':'未匹配到足够的建筑轮廓，站房和山屋为示意。')}</p>
    <p>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap 贡献者</a> · ODbL 1.0　　
    <a href="${versioned(asset(resort.base+'/atlas.json'))}" download="${resort.id}-atlas.json">模型线路数据</a></p>
  </section>`:`
  <section class="source-text">
    <h3>模型比例</h3>
    <p>${t('山体的长、宽、高按 1∶{scale} 等比制作。实地 {scale} 米缩为 1 米。远景会适当放大人物与吊具，可在图层里切换至原比例。建筑、林木与雪上设施采用艺术复原。',{scale:resort.scale})}</p>
    <h3>线路与赛场</h3>
    ${sources()}
    <h3>使用边界</h3>
    <p>独立微缩作品，展示模拟运行状态。实际雪道、索道和活动安排请以雪场当日公告为准。请勿用于实地导航。</p>
    <h3>地理数据</h3>
    <p>线路和建筑轮廓 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>，按 ODbL 1.0 提供。公开高程采样间距约 30 米。</p>
    <p><a href="${asset(resort.base+'/survey.json')}" download="${resort.id}-survey.json">原始线路与轮廓</a> · <a href="${asset(resort.base+'/atlas.json')}" download="${resort.id}-atlas.json">模型线路数据</a> · <a download="credits.txt" href="${asset('/credits.txt')}">来源与许可</a></p>
    <p class="source-credit" lang="en">produced using <a href="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM" target="_blank" rel="noopener">Copernicus WorldDEM-30</a> © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>
  </section>`

const guide=`<section class="guide">
  <div>${icon('rotate',23)}<div><h3>转动这座山</h3><p>拖动旋转，滚轮或双指缩放。右键拖动、按住 Shift 拖动或双指平移。</p></div></div>
  <div>${icon('map',23)}<div><h3>找到一条雪道</h3><p>从「雪道索引」搜编号或名称，点「连播」按当前结果依次看完全程，点「平面图」可以打印。放大沙盘后，点滑手或上行吊具就能跟随。</p></div></div>
  <div>${icon('skier',23)}<div><h3>靠近滑手和缆车</h3><p>跟拍和第一视角都可以拖动环视。用「单板」「双板」切换滑手装备，按 B 也可以。选择会保留到后续镜头。点「还原」或按 Shift + B 恢复各条线路的预设。混合索道能切换吊箱和吊椅。点地图按钮或按 M 查看位置，轻点图中线路可跳转。雪场图鉴内的环游会在索道和雪道之间自动切换。</p></div></div>
  <div>${icon('scan',23)}<div><h3>键盘操作</h3><p>方向键旋转，加减键缩放，空格暂停或播放，H 隐藏或恢复控件，Home 复位，Esc 退出当前视图。</p></div></div>
</section>`

export function openDialog(kind:string,atlas:Atlas) {
  const el=$<HTMLDialogElement>('#modal')
  const catalog=kind==='library'
  const title=catalog?'雪场图鉴':kind==='info'?'浏览指南':'数据与比例'
  el.innerHTML=`<div class="panel-head"><h2 id="modalHeading">${t(title)}</h2>${import.meta.env.MODE==='miniature'?'':'<div data-lang-slot></div>'}${action('modal-close','关闭窗口','close')}</div>
    <div class="modal-body">
      ${catalog?(resorts.includes(resort)?resorts:[resort]).map((entry,i)=>{
        const active=entry===resort
        const [runs,lifts,events]=active
          ? [atlas.routes.filter(isPublic).length,atlas.lifts.filter(l=>!resorts.includes(resort)||l.id!=='T').length,atlas.routes.filter(r=>r.level==='park'&&!r.variantOf).length]
          :entry.counts
        return `<button class="catalog" data-resort="${entry.id}" aria-current="${active}">
          <img src="${versioned(asset(entry.cover))}" alt="" width="400" height="230">
          <span class="eyebrow">${String(i+1).padStart(2,'0')}　/　${display(entry.region)}</span>
          <strong>${display(entry.name)} ${icon('arrow')}</strong>
          <span>${t(entry.id==='yunding'?'{runs} 条编号雪道　·　{lifts} 条主索道　·　{events} 项竞技场地':'{runs} 段雪道　·　{lifts} 条上山线',{runs,lifts,events})}</span>
        </button>`
      }).join('')+`<button class="primary show-button" data-action="showcase">${icon('video',19)} 开始自动展播</button>
      <button class="loop-button" data-action="loop">${icon('route',18)} 上山再滑一圈 <span>${resort.cycle&&resort.cycle.length>2?resort.cycle.map(([key])=>key).join(direction==='rtl'?' ← ':' → '):display(resort.id==='yunding'?resort.lift+' 号索道':atlas.lifts.find(l=>l.id===resort.lift)?.name??'')+' '+icon('arrow',14)+' '+resort.hero}</span></button>
      ${import.meta.env.MODE==='miniature'?'':`<div class="catalog-global">
        <a href="${galleryLink(resort.id)}">雪场精选 ${icon('map',15)}</a>
        <a href="${placeLink(resort.id==='yunding'?'genting':resort.id).replaceAll('&','&amp;')}">雪场地点 ${icon('map',15)}</a>
        <a href="?view=earth&amp;resort=${resort.id==='yunding'?'chongli':resort.id}">爱滑雪么首页 ${icon('arrow',15)}</a>
        <a href="?view=mountain&amp;resort=${resort.id==='yunding'?'chongli':resort.id}&amp;planner=1">全山连滑 ${icon('route',16)}</a>
      </div>`}
      <p class="catalog-note">${t('展播从日间到夜场，循环播放 {count} 个镜头。环游到站后自动切换，换乘为模拟转场。按 Esc 退出。',{count:resort.show.length})}</p>`:
      kind==='info'?guide+`<button class="source-link" data-action="data">数据与比例 ${icon('right',16)}</button>`:about()}
    </div>`
  if(!el.open)el.showModal()
  el.querySelector('button')?.focus()
}

function toggle(key:string,title:string,cur:boolean,glyph:Glyph) {
  return `<button class="setting" role="switch" data-action="${key}" aria-checked="${cur}">
    ${icon(glyph,18)}<span>${display(title)}</span><b></b>
    </button>`
}

export class Popover {
  readonly el=$('#popup')
  active=''
  close(focus=false) {
    const old=this.active
    if(!old)return
    this.el.hidden=true
    this.active=''
    this.el.replaceChildren()
    button(old).setAttribute('aria-expanded','false')
    if(focus)button(old).focus()
  }
  position(){
    if(!this.active)return
    const b=button(this.active).getBoundingClientRect()
    const w=this.el.offsetWidth,h=this.el.offsetHeight
    const side=this.active==='layers'&&(innerWidth>730||innerHeight<=570&&innerWidth>innerHeight)
    const x=Math.min(innerWidth-14-w,Math.max(14,side?b.left-w-13:b.right-w+36))
    const y=side?b.top-h*.58:this.active==='layers'?b.top-h-12:b.bottom+10
    this.el.style.left=x+'px'
    this.el.style.top=Math.max(10,Math.min(innerHeight-h-12,y))+'px'
  }
  show(kind:'weather'|'layers',time:TimeOfDay,snow:boolean,tags:boolean,colored:boolean,exact:boolean) {
    if(this.active===kind) {this.close(true);return}
    this.close()
    this.active=kind
    this.el.hidden=false
    this.el.innerHTML=kind==='weather'?
      `<h3>${t('光照与天气')}</h3>
        <div class="times">${Object.entries(times).map(([key,[label,glyph]])=>`<button data-time-choice="${key}" aria-pressed="${time===key}">${icon(glyph,20)}${t(label)}</button>`).join('')}</div>
        ${toggle('snow','飘雪',snow,'snow')}`:
      `<h3>${t('图层与比例')}</h3>
        ${toggle('tags','地标和线路编号',tags,'pin')}${toggle('color','按难度着色',colored,'route')}
        ${toggle('exact','人物与吊具原比例',exact,'ruler')}
        <p>${t('着色后可点编号查路线，虚线表示推定走向。关闭原比例时，远景会放大人物与吊具。')}</p>
        <button class="clean-action" data-action="cinema">${icon('scan',17)}${t('隐藏控件观看')}</button>`
    button(kind).setAttribute('aria-expanded','true')
    this.position()
    if(button(kind).matches(':focus-visible'))this.el.querySelector('button')?.focus()
  }
}
