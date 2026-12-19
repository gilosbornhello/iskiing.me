import type { TimeOfDay } from '../scene/world'
import { t as tr } from '../i18n/core'
import { clamp } from '../scene/field'
import { Directory, km, meters, type Line } from './domain'
import { Listing, connections, startPanel, summary } from './list'
import type { Place } from './places'
import { placeDetail } from './guide'
import { Planner } from './planner'
import { mast, shell, tools, top, equipment, Popups } from './chrome'
import { profile } from './widgets'
import { Drawer, TripLinks } from './state'
import type { Selection } from './stage'

export interface Account {
  isFavorite(resort: string, route?: string): boolean
  toggleFavorite(item:{resort:string,name:string,route?:string,routeName?:string}): boolean
  getMusic(): boolean
  toggleMusic(): boolean
}

export class Panel {
  readonly root = document.createElement('section')
  readonly dir: Directory
  readonly account: Account
  readonly sheet: Drawer
  readonly list: Listing
  readonly plan: Planner
  readonly links: TripLinks
  readonly popups: Popups
  selection: Selection = {detail:false,at:0}
  readonly body: HTMLElement
  private readonly banner: HTMLElement
  private listTop = 0
  private readonly guideStates = new Map<string,{scroll:number,topics:Map<string,boolean>}>()

  constructor(dir: Directory, places: Place[],account: Account,resize: () => void) {
    this.account = account
    this.root.className = 'lod'
    this.root.setAttribute('aria-label','雪场地图')
    this.root.innerHTML = shell(dir)
    document.querySelector('#interface')!.append(this.root)
    this.body = this.root.querySelector('.lod-panel-body')!
    this.banner = this.root.querySelector('.lod-selection')!
    this.popups = new Popups(this.root)
    this.dir = dir
    this.links = new TripLinks(dir)
    this.sheet = new Drawer(this.root,resize)
    this.list = new Listing(dir,places,key => this.saved(key))
    this.plan = new Planner(dir)
    this.restore()
  }
  saved(key?: string) { return this.account.isFavorite(this.dir.id,key) }
  restore() {
    const q = this.links.params
    const line = this.dir.lines.get(q.get('route') ?? '')
    const place = !line ? this.list.places.find(p => p.id === q.get('poi')) : undefined
    const through = q.get('via')
    const at = clamp(Number(q.get('at')) || 0,0,.985)
    if (line || place) {
      this.selection = {line,place,at,detail:!!line && (q.has('at') || q.has('detail'))}
      this.list.tab = place ? 'places' : line?.level === 'lift' ? 'lifts' : 'runs'
    }
    if (q.get('planner') === '1') {
      this.plan.open(q.get('autoStart') === '1' ? undefined : line,at,
        through === 'WY' || through === 'YW' ? through : undefined,q)
      this.sheet.expanded = true
    } else {
      const tab = q.get('tab')
      if (!line && !place && (tab === 'lifts' || tab === 'places' || tab === 'guide')) {
        this.list.tab = tab
        this.sheet.expanded = tab === 'guide' && !q.has('poi')
      }
    }
  }
  location(inPlan = this.plan.active) {
    if (inPlan) {
      const {trip,mode,request,auto} = this.plan
      const start = trip?.legs[0]
      return {planner:1,route:start?.key ?? request.start,at:(start?.start ?? request.at)?.toFixed(5),
        via:request.through,mode,limit:request.limit,auto,autoStart:!request.start,to:request.end,until:request.until?.toFixed(5),
        plan:mode === 'free' || !trip ? undefined : this.dir.net.encode(trip.legs)}
    }
    const {line,at,place,detail} = this.selection
    return {route:line?.key,at:detail || at ? at.toFixed(5) : undefined,poi:place?.id,tab:this.list.tab}
  }
  updateHeader(time: TimeOfDay, labels: boolean) {
    const prev = document.activeElement as HTMLElement | null
    const focus = prev?.closest('.lod-top,.lod-mast,.lod-stack')
    this.sheet.sync()
    this.root.querySelector('.lod-mast')!.innerHTML = mast(this.dir,this.saved(),this.account.getMusic())
    this.root.querySelector('.lod-top')!.innerHTML = top(this.dir,time,this.plan.active)
    this.root.querySelector('.lod-stack')!.innerHTML = tools(this.sheet.collapsed,labels,
      this.plan.active && !this.plan.target && !!this.plan.trip)
    if (focus && prev) {
      const next = [...focus.querySelectorAll('button')].find(b =>
        b.dataset.lod === prev.dataset.lod && b.dataset.value === prev.dataset.value)
      next?.focus({preventScroll:true})
    }
  }
  private gear() {
    for (const el of this.root.querySelectorAll('[data-gear]')) el.innerHTML = equipment(this.links.gear)
  }
  swapGear() { this.links.gearSwap(); this.gear() }
  results() {
    const box = this.body.querySelector<HTMLElement>('.lod-results')
    if (box) box.innerHTML = this.list.render(this.selection.line)
  }

  unselect() {
    const picked = !!this.selection.line
    this.selection = {at:0,detail:false}
    this.root.dataset.brief = 'false'
    this.banner.hidden = true
    this.banner.replaceChildren()
    return picked
  }

  render(keep = false) {
    const {line,place,detail} = this.selection
    const prev = this.body.querySelector<HTMLElement>('.lod-scroll')
    const scrollTop = prev?.scrollTop ?? 0
    if (prev?.classList.contains('lod-results')) this.listTop = scrollTop
    if (prev?.dataset.guide) {
      const topics = new Map<string,boolean>()
      prev.querySelectorAll('details').forEach(d => topics.set(d.dataset.topic!,d.open))
      this.guideStates.set(prev.dataset.guide,{scroll:scrollTop,topics})
    }
    const use = this.plan.active ? 'plan' : detail && line ? 'detail' : place ? 'place' : 'list'
    this.root.dataset.mode = use
    this.root.dataset.tab = this.list.tab
    const brief = line && use === 'list' && !this.sheet.collapsed
    const picking = this.plan.active && !!this.plan.target
    this.root.dataset.picking = String(picking)
    this.banner.hidden = !brief && !picking
    this.root.dataset.brief = String(!!brief)
    this.banner.innerHTML = picking ? this.plan.prompt() : brief ? summary(line,this.saved(line.key)) : ''
    if (this.plan.active) this.body.innerHTML = this.plan.render()
    else if (detail && line) {
      this.body.innerHTML = startPanel(line,this.dir,this.saved(line.key))
      this.at(this.selection.at)
    } else if (place) this.body.innerHTML = placeDetail(place,this.list.places,this.dir,this.list.tab === 'guide')
    else { this.body.innerHTML = this.list.chrome(); this.results() }
    this.gear()
    const scroll = this.body.querySelector<HTMLElement>('.lod-scroll')
    const guide = scroll?.dataset.guide && this.guideStates.get(scroll.dataset.guide)
    if (scroll && guide) {
      scroll.querySelectorAll('details').forEach(d => {
        const open = guide.topics.get(d.dataset.topic!)
        if (open !== undefined) d.open = open
      })
      scroll.scrollTop = guide.scroll
    }
    else if (scroll && keep && prev) scroll.scrollTop = scrollTop
    else if (scroll?.classList.contains('lod-results') && !prev?.classList.contains('lod-results')) scroll.scrollTop = this.listTop
  }

  at(t: number) {
    const line = this.selection.line
    if (!line) return
    const at = this.selection.at = clamp(t,0,.985)
    const slider = this.body.querySelector<HTMLInputElement>('[data-field=at]')
    if (!slider) return
    const x = Math.round(at*1000)
    slider.value = String(x)
    const height = meters(line.point(at)[1]+this.dir.atlas.datum)
    const left = km(line.remaining(at))
    slider.setAttribute('aria-valuetext',tr('{n}%，海拔 {height}，剩余 {left}',{n:Math.round(at*100),height,left}))
    this.body.querySelector('[data-height]')!.textContent = tr(line.indoor ? '模拟海拔 {height}' : '海拔 {height}',{height})
    this.body.querySelector('[data-remain]')!.textContent = tr('剩余 {left}',{left})
    this.body.querySelector('[data-elevation]')!.innerHTML = profile(line,at)
    this.body.querySelector('[data-connections]')!.innerHTML = connections(line,this.dir,at)
  }

  select(line: Line, at = 0, detail = false) {
    this.plan.active = false
    this.sheet.collapsed = false
    this.sheet.expanded = false
    const tab = line.level === 'lift' ? 'lifts' : 'runs'
    if (tab !== this.list.tab) this.list.reset()
    this.list.tab = tab
    this.selection = {line,detail,at}
  }

  place(p: Place) {
    this.plan.active = false
    this.sheet.collapsed = this.sheet.expanded = false
    this.selection = {place:p,at:0,detail:false}
  }

  clear() {
    this.plan.active = false
    this.plan.target = undefined
    this.selection = {at:0,detail:false}
    this.sheet.expanded = this.sheet.collapsed = false
  }
}
