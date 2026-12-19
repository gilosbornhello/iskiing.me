import type { TimeOfDay } from '../scene/world'
import type { Directory, Gear } from './domain'
import type { Place } from './places'
import { esc, external } from './widgets'
import { explicitLanguage, lang, localize, t } from '../i18n/core'

export type Screen = 'mountain' | 'earth' | 'map' | 'resort' | 'play' | 'race'
export type Parameters = Record<string,number|string|boolean|undefined>
export class TripLinks {
  readonly dir: Directory
  readonly params = new URLSearchParams(location.search)
  day: TimeOfDay
  snow: boolean
  gear: Gear
  constructor(dir: Directory) {
    this.dir = dir
    const time = this.params.get('time')
    this.day = time === 'sunset' || time === 'night' ? time : 'day'
    this.snow = this.params.get('snow') === '1'
    let stored = ''
    try { stored = localStorage.getItem('iskiing.gear') ?? '' } catch { /* WebView with no storage */ }
    this.gear = (this.params.get('gear') || stored) === 'skis' ? 'skis' : 'board'
  }
  gearSwap() {
    this.gear = this.gear === 'board' ? 'skis' : 'board'
    try { localStorage.setItem('iskiing.gear',this.gear) } catch { /* session only */ }
  }
  href(view: Screen, more: Parameters = {}) {
    const target = new URL(location.href)
    target.search = ''
    target.hash = ''
    if (explicitLanguage) target.searchParams.set('lang',explicitLanguage)
    const props: Parameters = {view,resort:this.dir.id,time:this.day,snow:this.snow,gear:this.gear,...more}
    for (const [key,value] of Object.entries(props)) {
      if (value === undefined || value === false || value === '') continue
      target.searchParams.set(key,value === true ? '1' : String(value))
    }
    return target.toString()
  }

  /** POIs use the place name for Chinese providers. Never pass a raw WGS84
   * coordinate as a GCJ-02 destination or suggest turn-by-turn piste guidance. */
  outside(side: string, place?: Place) {
    const {dir} = this
    const local = !!dir.sides.length
    const mountain = local ? (side === 'wanlong' ? '万龙滑雪场' : '密苑云顶滑雪公园') : dir.name
    const china = local || dir.site?.area.code === 'CN'
    const name = place?.query || [local ? '崇礼' : dir.region,mountain,place?.title].filter(Boolean).join(' ')
    const point = place ? place.geo : local ? side === 'wanlong' ? [115.391720,40.968387] :
      [115.429775,40.946769] : dir.site && [dir.site.area.lon,dir.site.area.lat]
    const [lon,lat] = point ?? []
    const google = 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(
      place?.query || !point ? name : lat+','+lon)
    const amap = 'https://uri.amap.com/search?view=map&callnative=0&keyword='+encodeURIComponent(name)
    const osm = 'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=16/'+lat+'/'+lon
    const heading = lang==='zh' ? name : [local ? localize('崇礼') : localize(dir.region),
      localize(mountain),place && localize(place.title)].filter(Boolean).join(' · ')
    return `<h3>${esc(heading)}</h3><p>地点用于出行参考。请核对目的地与可用入口，场内路线以现场安排为准。</p>
      <div class="lod-links">${china ? external(amap,'在高德地图搜索') : external(google,'在 Google 地图查看')}
      ${point ? external(osm,place?.reference ? '查看参照位置' : '查看 OpenStreetMap') : ''}</div>
      ${!point ? '<p class="lod-hint">只按名称搜索，没有提供坐标。</p>' :
        `<p class="lod-coord-text">${place?.reference || !place && local ? t('片区参照')+' · ' : ''}<bdi dir="ltr">WGS84 · ${lat.toFixed(5)}, ${lon.toFixed(5)}</bdi></p>`}`
  }
}

export class Drawer {
  private readonly root: HTMLElement
  private readonly panel: HTMLElement
  private readonly grip: HTMLButtonElement
  private readonly change: () => void
  private lastSwipe = -1000
  expanded = false
  collapsed = false

  constructor(root: HTMLElement,change: () => void) {
    this.root = root
    this.panel = root.querySelector('.lod-panel')!
    this.grip = root.querySelector('.lod-grip')!
    this.change = change
    let start: {y:number,h:number,id:number} | undefined
    this.grip.addEventListener('pointerdown',e => {
      this.grip.setPointerCapture(e.pointerId)
      start = {y:e.clientY,h:this.panel.offsetHeight,id:e.pointerId}
    })
    this.grip.addEventListener('pointermove',e => {
      if (start?.id !== e.pointerId) return
      const h = Math.max(160,Math.min(innerHeight-108,start.h+start.y-e.clientY))
      this.panel.style.height = h+'px'
    })
    const release = (e: PointerEvent) => {
      if (!start || start.id !== e.pointerId) return
      this.panel.style.removeProperty('height')
      const delta = e.clientY-start.y
      start = undefined
      if (Math.abs(delta) < 14 || e.type === 'pointercancel') return
      this.lastSwipe = performance.now()
      if (delta > 80 && !this.expanded) this.collapsed = true
      this.expanded = delta < 0
      this.change()
    }
    for (const name of ['pointerup','pointercancel','lostpointercapture'] as const)
      this.grip.addEventListener(name,release)
    this.searchViewport()
  }

  // WKWebView can move its visual viewport to the input without changing
  // innerHeight. XWeb can also shrink both at once. Keep results and the
  // keyboard dismissal button above the keyboard in either case.
  private searchViewport() {
    const vv = window.visualViewport, root = this.root
    const focused = () => root.querySelector<HTMLInputElement>('[data-field="query"]:focus')
    let screenHeight = innerHeight, frame = 0
    const clear = () => {
      root.removeAttribute('data-keyboard')
      root.style.removeProperty('--vv-start')
      root.style.removeProperty('--vv-height')
    }
    const update = () => {
      frame = 0
      if (!focused()) return clear()
      const h = vv?.height ?? innerHeight
      if (Math.max(screenHeight,innerHeight)-h < 72 || (vv?.scale ?? 1)>1.08) return clear()
      root.dataset.keyboard = h < 290 ? 'compact' : 'open'
      root.style.setProperty('--vv-start',Math.max(0,Math.round(vv?.offsetTop ?? 0))+'px')
      root.style.setProperty('--vv-height',Math.floor(h)+'px')
    }
    const schedule = () => {
      if (!frame && (root.dataset.keyboard || focused())) frame = requestAnimationFrame(update)
    }
    this.root.addEventListener('focusin',() => {
      if (!focused()) return
      screenHeight = innerHeight
      schedule()
    })
    // Delay the collapse on blur until the result that was tapped receives its click.
    this.root.addEventListener('focusout',() => {
      if (root.dataset.keyboard) window.setTimeout(schedule,200)
    })
    this.root.addEventListener('keydown',e => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) focused()?.blur()
    })
    window.addEventListener('resize',schedule)
    vv?.addEventListener('resize',schedule)
    vv?.addEventListener('scroll',schedule)
  }
  toggle() {
    if (performance.now()-this.lastSwipe < 250) return
    this.expanded = !this.expanded
    this.change()
  }
  sync() {
    this.root.dataset.size = this.collapsed ? 'hidden' : this.expanded ? 'expanded' : 'normal'
    this.grip.setAttribute('aria-expanded',String(this.expanded))
    this.grip.setAttribute('aria-label',t(this.expanded ? '收起雪场资料' : '展开雪场资料'))
  }
}
