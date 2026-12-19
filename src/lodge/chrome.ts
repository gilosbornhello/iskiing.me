import type { TimeOfDay } from '../scene/world'
import { localize, t } from '../i18n/core'
import { galleryLink, hasModel } from '../data/series'
import { supportDialog } from '../mobile'
import type { Directory, Gear } from './domain'
import { data, esc, glyph, pressed, tool } from './widgets'
import { gates, sourcesText } from './guide'

export const skies = {day:'晴昼',sunset:'日落',night:'夜色'}
export function shell(dir: Directory) {
  return `<div class="lod-overlay"></div>
    <header class="lod-mast lod-avoid"></header>
    <div class="lod-top lod-avoid"></div>
    <section class="lod-panel lod-avoid" aria-label="雪场资料与规划">
      <button class="lod-grip" data-lod="expand" aria-label="展开雪场资料"><i></i></button>
      <div class="lod-panel-body"></div>
    </section>
    <div class="lod-stack lod-avoid"></div>
    <div class="lod-selection lod-avoid" hidden></div>
    <div class="lod-foot lod-avoid">
      <button class="lod-north" ${data('north')} aria-label="正北朝上" title="正北朝上">
        <span>N</span><svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">
          <path d="M17 2L22.7 17H11.3Z" fill="#f46332"/><path d="M17 32L22.7 17H11.3Z" fill="#e6f7ff"/>
        </svg></button>
      <div class="lod-scale"></div>
      <button class="lod-credit" ${data('about')}>${dir.site ? 'OpenSkiData' : '云顶微缩版'} · © OpenStreetMap${glyph('info',13)}</button>
    </div>
    <div class="lod-message" hidden role="status"></div>
    <dialog class="lod-modal" aria-labelledby="lod-dialog-name"></dialog>`
}
export function mast(dir: Directory, liked: boolean, music: boolean) {
  return `${tool('earth','返回地球','return',{size:20})}
    <div class="lod-identity">
      <h1><button ${data('about')} title="${esc(localize(dir.name))} · ${t('雪场档案')}" aria-label="${esc(t('{name}，查看雪场档案',{name:localize(dir.name)}))}">
        <span>${esc(localize(dir.name))}</span>${glyph('info',14)}</button></h1>
      <p>${dir.site?.area.simulation==='air'?t('模拟飞行与雪线')+' · ':dir.site?.area.simulation?t('模拟雪线')+' · ':dir.indoor ? t('室内模拟')+' · ' : ''}${esc(localize(dir.region || '爱滑雪么'))}</p>
    </div>
    ${tool('favorite',liked ? '取消收藏雪场' : '收藏雪场','heart',{on:liked})}
    ${tool('share','分享雪场','share')}
    ${tool('music',music ? '关闭音乐' : '开启音乐',music ? 'audio' : 'mute',{on:music})}`
}
function resortSwitch(dir: Directory) {
  return `<div class="lod-switch" role="group" aria-label="切换雪场">
    ${[['chongli','双场'],['wanlong','万龙'],['genting','云顶']].map(([key,title]) =>
      `<button type="button" ${data('area',key)} ${pressed(dir.id===key || dir.id === 'yunding' && key === 'genting')}>${title}</button>`).join('')}
    <button ${data('gates')}>联滑口</button></div>`
}

export function top(dir: Directory, day: TimeOfDay, plan: boolean) {
  return `${tool('planner','联滑规划','route',{text:'联滑',cls:'lod-route',on:plan,size:18})}
    ${dir.sides.length ? resortSwitch(dir) : tool('areas','换雪场','earth',{text:'换雪场'})}
    ${tool('areas','区域地图','map',{text:'地图',value:'focus',cls:dir.sides.length ? 'lod-map-tab' : ''})}
    ${tool('weather','光照、飘雪与图层',day==='day' ? 'sun' : day==='night' ? 'moon' : 'sunset',{text:skies[day],cls:'lod-sky'})}`
}

export function tools(collapsed: boolean, labels: boolean, itinerary: boolean) {
  return `<div class="lod-stack-section">
    ${tool('collapse',collapsed ? '显示雪场资料' : '全景模式',collapsed ? 'reopen' : 'expand',{size:19,on:collapsed})}
    ${tool('reset',itinerary ? '查看整条路线' : '适配全山','scan',{size:18})}
    ${tool('north','俯视雪场','layers',{size:18})}
    ${tool('labels',labels ? '隐藏名称' : '显示名称','pin',{size:18,on:labels})}
    </div>
    <div class="lod-stack-section">
    ${tool('in','放大','plus',{size:20})}
    ${tool('out','缩小','minus',{size:20})}</div>
    ${tool('about','雪场档案与操作','info',{size:18,cls:'lod-more-info'})}`
}

export function equipment(gear: Gear) {
  return tool('gear',gear === 'board' ? '当前为单板，切换双板' : '当前为双板，切换单板',gear,
    {text:gear === 'board' ? '单板' : '双板',size:16})
}
export function weather(time: TimeOfDay, snow: boolean, labels: boolean, color: boolean, playing: boolean) {
  return `<div class="lod-choice">${(Object.keys(skies) as TimeOfDay[]).map(s =>
    tool('time',skies[s],s==='day' ? 'sun' : s==='night' ? 'moon' : 'sunset',{text:skies[s],value:s,on:time===s})).join('')}</div>
    <div class="lod-flags">
      ${tool('snow','飘雪','snow',{text:'飘雪',on:snow})}
      ${tool('color','分级线路','route',{text:'分级线路',on:color})}
      ${tool('labels','地图名称','pin',{text:'地图名称',on:labels})}
      ${tool('playing','场景动画',playing ? 'play' : 'pause',{text:'场景动画',on:playing})}
    </div>
    <p class="lod-hint">光照和飘雪为虚拟场景。月亮标记表示地图有照明记录，实际夜场请查运营方公告。</p>
    ${tool('close','完成设置','check',{text:'完成',cls:'lod-wide'})}`
}
export function information(dir: Directory) {
  return `<div class="lod-info-title"><h3>${esc(localize(dir.name))}</h3><div data-lang-slot></div></div>
    <p>${esc(localize(dir.region))} · ${dir.indoor ? t('图上海拔')+' ' : ''}<bdi dir="ltr">${Math.round(dir.low)}–${Math.round(dir.high)} m</bdi></p>
    ${dir.indoor ? '<p>室内场馆采用模拟坡面。高差、均坡与剖面取自模型，地图记录的地表高程另列。</p>' : ''}
    <p>拖动旋转，双指移动和缩放。电脑可用 Shift 加拖动平移，方向键旋转，Home 复位。</p>
    <p>点名称或雪道查看剖面。选择起点后可分享位置，也可从这里开始一条联滑路线。</p>
    <div class="lod-guide-prompt">${tool('areas','区域地图','map',{text:'区域地图',value:'focus'})}
      ${tool('traffic','周边交通','train',{text:'周边交通'})}</div>
    ${hasModel(dir.id) ? `<div class="lod-guide-prompt">
      <a class="lod-mini-link" href="?view=resort&amp;resort=${dir.id}">三维沙盘</a>
      <a class="lod-mini-link" href="?view=show&amp;resort=${dir.id}&amp;paused=0">自动展播</a>
      <a class="lod-mini-link" href="${galleryLink(dir.id)}">雪场精选</a>
    </div>`:''}
    ${dir.sides.includes('genting') ? tool('miniature','云顶微缩展馆','box',{text:'云顶微缩展馆',cls:'lod-wide'}) : ''}
    <h3>地图与资料</h3>${sourcesText(dir)}`
}
export function gateSheet() {
  return `<p>点方向规划跨场路线，或点“定位”查看连接道。</p>
    ${gates()}<p class="lod-hint">此处模拟云龙通滑。现场通行需确认雪票权限、开放时间和返程安排。</p>`
}

export class Popups {
  readonly dialog: HTMLDialogElement
  private readonly root: HTMLElement
  private readonly message: HTMLElement
  private timer?: number
  private restore?: () => void
  constructor(host: HTMLElement) {
    this.root = host
    this.dialog = host.querySelector('dialog')!
    this.message = host.querySelector('.lod-message')!
    supportDialog(this.dialog)
    if (this.dialog.classList.contains('basic-dialog')) {
      this.dialog.addEventListener('keydown',e => {
        if (e.key !== 'Tab') return
        const items = [...this.dialog.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],textarea,summary,select:not(:disabled)')]
          .filter(el => el.offsetWidth > 0)
        const from = items.indexOf(document.activeElement as HTMLElement)
        if (from !== (e.shiftKey ? 0 : items.length-1)) return
        e.preventDefault()
        items[e.shiftKey ? items.length-1 : 0]?.focus()
      })
    }
    this.dialog.addEventListener('close',() => {
      this.root.removeAttribute('data-modal')
      this.restore?.()
      this.restore = undefined
    })
    this.dialog.addEventListener('click',e => {
      if (e.target !== this.dialog) return
      const b = this.dialog.getBoundingClientRect()
      if (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right)
        this.close()
    })
  }
  show(title: string, body: string) {
    const active = document.activeElement as HTMLElement | null
    const {lod,value} = active?.dataset ?? {}
    const wasOpen = this.dialog.open
    this.dialog.innerHTML = `<header><h2 id="lod-dialog-name">${esc(title)}</h2>${tool('close','关闭','close')}</header>
      <div class="lod-dialog-content">${body}</div>`
    if (!wasOpen) {
      const group = active?.closest('.lod-top,.lod-stack,.lod-mast')
      this.restore = () => {
        const replacement = group && [...group.querySelectorAll('button')].find(b =>
          b.dataset.lod===lod && b.dataset.value===value)
        ;(replacement ?? active)?.focus({preventScroll:true})
      }
      this.root.dataset.modal = this.dialog.classList.contains('basic-dialog') ? 'basic' : 'open'
      this.dialog.showModal()
    }
    if (wasOpen || this.dialog.classList.contains('basic-dialog')) {
      const buttons = [...this.dialog.querySelectorAll('button')]
      const next = wasOpen && lod ? buttons.find(b => b.dataset.lod===lod && b.dataset.value===value) : undefined
      ;(next ?? buttons[0])?.focus({preventScroll:true})
    }
  }
  close() { if (this.dialog.open) this.dialog.close() }
  say(text: string) {
    this.message.textContent = localize(text)
    this.message.hidden = false
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.message.hidden = true,2800)
  }
  async share(title: string,url: string) {
    if (navigator.share) {
      try { await navigator.share({title,url}); return }
      catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return }
    }
    try {
      await navigator.clipboard.writeText(url)
      this.say('链接已复制，可粘贴分享')
    } catch {
      this.show('分享链接',`<p>${esc(title)}</p><textarea readonly aria-label="分享链接" rows="4">${esc(url)}</textarea>
        <p class="lod-hint">长按链接复制，或在电脑上按 Ctrl / ⌘ + C。</p>`)
      const input = this.dialog.querySelector('textarea')!
      input.focus()
      input.select()
    }
  }
}
