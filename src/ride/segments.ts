import { Vector3 } from 'three'
import { t } from '../i18n/core'
import { isLift } from '../data/resorts'
import { clamp } from '../scene/field'
import { raceDistance } from './course'
import { art, button, distance, safe, shareUrl, titleOf, type Display } from './ui'

export function segmentPanel(d:Display) {
  const s=d.session, g=s.guide
  const valid=[...g.net.items].filter(([key,item])=>s.mode==='play'||
    !isLift(item) && (g.net.length(key)>=raceDistance || key===g.key))
  const choices=valid.map(([key,item])=>
    '<option value="'+safe(key)+'"'+(key===g.key?' selected':'')+'>'+safe(titleOf(item))+' · '+distance(g.net.length(key))+'</option>').join('')
  return `
    <div class="rd-route-select"><select aria-label="${t('选择线路')}">${choices}</select></div>
    <div class="rd-profile">
      <div><span>${art('mountain',16)}<output data-high></output></span><span data-now></span></div>
      <canvas width="936" height="194" aria-hidden="true"></canvas>
      <input type="range" dir="ltr" min="0" max="10000" aria-label="${t('选择沿途起点')}">
      <div><span>${t('起点')}</span><button data-do="from-here">${t('当前位置')}</button><span data-end></span></div>
    </div>
    <div class="rd-cta">
      ${button('share','复制所选起点链接','link','分享起点')}
      ${button('new-route','从选定位置出发','play','出发','','rd-primary')}
    </div>
    <div id="rd-share" hidden><label>${t('复制此链接即可分享沿途起点')}
        <input readonly dir="ltr" aria-label="${t('所选起点链接')}"></label></div>
    <span class="rd-note">${t(s.mode==='race'?'旗门挑战只显示满足赛程的起点。':'滑块对应线路进度，曲线为模拟海拔。')}</span>`
}

export function selection(dialog:HTMLDialogElement) {
  const key=dialog.querySelector('select')?.value
  if (!key) return
  const at=dialog.querySelector<HTMLInputElement>('.rd-profile input')?.valueAsNumber??0
  return {key,at:at/10000}
}

/** The picker works on a candidate station. Looking around never moves
 * the live rider, records distance or mutates a planned trip. */
export function mountProfile(d:Display,dialog:HTMLDialogElement) {
  const s=d.session, g=s.guide
  const select=dialog.querySelector('select')!
  const panel=dialog.querySelector<HTMLDivElement>('.rd-profile')!
  const slider=panel.querySelector('input')!
  const c=panel.querySelector('canvas')!.getContext('2d')!
  const {width:w,height:h}=c.canvas
  const v=new Vector3()
  const altitude=s.height-s.guest.pos.y
  const draw=()=>{
    const choice=selection(dialog)!
    const path=g.net.paths.get(choice.key)!
    const length=path.length
    const heights=Array.from({length:161},(_,i)=>path.get(length*i/160,v).y)
    const low=Math.min(...heights), high=Math.max(...heights)
    const x=(t:number)=>17+t*(w-34)
    const y=(z:number)=>h-15-(z-low)/Math.max(1,high-low)*(h-32)
    const now=path.get(length*choice.at,v)
    const before=distance(length*choice.at), remaining=distance(length*(1-choice.at))
    panel.querySelector('[data-high]')!.textContent=t('海拔 {altitude} m',{altitude:Math.round(now.y+altitude).toLocaleString()})
    panel.querySelector('[data-now]')!.textContent=t('距起点 {before} · 余 {left}',{before,left:remaining})
    panel.querySelector('[data-end]')!.textContent=distance(length)
    slider.setAttribute('aria-valuetext',t('{before}，剩余 {left}',{before,left:remaining}))
    dialog.querySelector<HTMLInputElement>('#rd-share input')!.value=shareUrl(d,choice)
    const label=dialog.querySelector('[data-do=share] span')!
    label.textContent=t('分享起点')
    c.clearRect(0,0,w,h)
    c.beginPath()
    for (let i=1;i<4;i++) { c.moveTo(x(i/4),7); c.lineTo(x(i/4),h-7) }
    c.strokeStyle='#c5efff28'
    c.setLineDash([5,8])
    c.lineWidth=2
    c.stroke()
    c.setLineDash([])
    c.beginPath()
    heights.forEach((n,i)=>i?c.lineTo(x(i/160),y(n)):c.moveTo(x(0),y(n)))
    c.lineWidth=4
    c.strokeStyle='#9ceaff'
    c.stroke()
    c.lineTo(x(1),h)
    c.lineTo(x(0),h)
    c.closePath()
    const fill=c.createLinearGradient(0,0,0,h)
    fill.addColorStop(0,'#39dbff80')
    fill.addColorStop(1,'#2c89b111')
    c.fillStyle=fill
    c.fill()
    const pick=x(choice.at)
    c.fillStyle='#ff934b'
    c.fillRect(pick-1.5,y(now.y),3,h-y(now.y))
    c.beginPath()
    c.arc(pick,y(now.y),10,0,Math.PI*2)
    c.fill()
    c.strokeStyle='#fff'
    c.lineWidth=4
    c.stroke()
  }
  const update=(current:boolean)=>{
    if (current) select.value=g.key
    const length=g.net.length(select.value)
    const max=s.mode==='race'?clamp(1-raceDistance/length):clamp(1-1/length,0,.999)
    slider.max=String(Math.floor(max*10000))
    slider.disabled=max<=0
    slider.value=String(Math.round((current?(s.skier?.race?s.skier.start/g.length:g.position):0)*10000))
    draw()
  }
  select.addEventListener('change',()=>update(false))
  slider.addEventListener('input',draw)
  panel.querySelector('button')!.addEventListener('click',()=>update(true))
  update(true)
}
