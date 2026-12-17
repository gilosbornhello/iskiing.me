import { pageTitle } from '../brand'
import { itemKey, resort } from '../data/resorts'
import { getGlobal } from '../global/site'
import { villageIds } from '../data/series'
import type { CameraRig } from '../scene/camera'
import type { Mountain } from '../scene/world'
import type { Traffic } from '../scene/traffic'
import { Actions } from './actions'
import { Directory, type Sort } from './domain'
import { Panel, type Account } from './panel'
import { featuredPlaces, places, type Stop } from './places'
import { Stage } from './stage'

/** The host owns the single Three renderer and clock. The lodge only
 * manipulates that rig and publishes UI changes inside #interface. */
export class Board {
  playing = true
  readonly speed = 1
  private readonly rig: CameraRig
  private readonly traffic: Traffic
  private readonly stage: Stage
  private readonly panel: Panel
  private readonly actions: Actions
  private readonly canvas = document.querySelector<HTMLCanvasElement>('#stage')!
  private active = true
  private sized = false
  private held = ''

  constructor(world: Mountain,rig: CameraRig,traffic: Traffic,account: Account) {
    this.rig = rig
    this.traffic = traffic
    this.playing = !rig.reduced
    const dir = new Directory(world.atlas,resort,getGlobal(world.atlas))
    document.title = pageTitle(dir.name+' · 雪场地图')
    const panel = this.panel = new Panel(dir,places(dir,world.field),account,() => this.refresh(true))
    const stage = this.stage = new Stage(panel.root,world,rig,dir)
    this.actions = new Actions(panel,stage,(keep,frame) => this.refresh(keep,frame),
      action => this.camera(action),(time,snow) => { world.day = time; stage.atmosphere(snow) },
      toggle => toggle ? this.playing = !this.playing : this.playing)
    world.day = panel.links.day
    stage.atmosphere(panel.links.snow)
    this.listen()
    this.refresh(false,false)
    this.readGuide(world)
    if (dir.site && villageIds.includes(dir.id)) {
      void import('./settlement').then(m => m.settlement(world,dir,panel.list.places)).then(added => {
        if (!added) return
        const {selection,plan,list} = panel
        if (selection.place?.roof && !plan.active && this.sized) stage.frame(selection,plan)
        if (list.tab==='places' || selection.place) stage.marks(list,selection,plan)
        document.dispatchEvent(new CustomEvent('iskiing:invalidate',{detail:{shadows:true}}))
      }).catch(() => { /* Optional buildings never block the map or search. */ })
    }
  }

  /** Defer the local guide to the selected stop. A failed guide request must
   * not prevent the map, station catalogue, planning or game from loading. */
  private readGuide(world: Mountain) {
    const panel = this.panel, {dir,list} = panel
    const guides = import.meta.glob<{default:Stop}>('./stops/*.ts')
    const load = guides['./stops/'+dir.id+'.ts']
    if (!load) return
    const initial = panel.selection
    void load().then(({default:stop}) => {
      list.stop = stop
      const featured = featuredPlaces(dir,world.field,stop)
      list.places.unshift(...featured)
      if (!panel.plan.active && panel.selection === initial && !initial.line) {
        const place = featured.find(p => p.id === panel.links.params.get('poi'))
        if (place) {
          list.tab = 'places'
          panel.place(place)
          this.refresh()
          document.dispatchEvent(new Event('iskiing:invalidate'))
          return
        }
      }
      const count = panel.root.querySelector('[data-lod=tab][data-value=places] small')
      if (count) count.textContent = String(list.places.length)
      if (list.tab === 'guide') this.refresh(true,false)
      if (list.tab === 'places') {
        panel.results()
        this.stage.marks(list,panel.selection,panel.plan)
        document.dispatchEvent(new Event('iskiing:invalidate'))
      }
    }).catch(() => {
      if (panel.links.params.get('poi')) panel.popups.say('地点资料暂未载入，请稍后再试')
    })
  }

  private refresh(keep = false, frame = true) {
    const panel = this.panel
    const button = document.activeElement as HTMLElement | null
    const id = button?.dataset.lod, value = button?.dataset.value, field = button?.dataset.field
    const focused = button && (id || field) &&
      (CSS.supports('selector(:focus-visible)') ? button.matches(':focus-visible') : true)
    const onMap = button?.classList.contains('lod-pin')
    panel.updateHeader(panel.links.day,this.stage.labels)
    panel.render(keep)
    this.stage.marks(panel.list,panel.selection,panel.plan)
    if (frame && this.sized) this.stage.frame(panel.selection,panel.plan)
    if (focused) {
      const next = [...panel.root.querySelectorAll<HTMLElement>('[data-lod],[data-field]')].find(el =>
        (id ? el.dataset.lod===id && value===el.dataset.value : field===el.dataset.field) &&
        onMap===el.classList.contains('lod-pin') && !!el.offsetWidth)
      const fallback = panel.plan.target ? '[data-lod=cancel-target]' :
        panel.plan.active ? '[data-field=from]' : '[data-lod=back], .lod-tabs [aria-pressed=true]'
      ;(next ?? panel.root.querySelector<HTMLElement>(fallback))?.focus({preventScroll:true})
    }
  }
  private camera(action: string) {
    const {rig,panel} = this
    if (action === 'in' || action === 'out') rig.zoom(action==='in' ? .7 : 1/.7)
    else if (action === 'north') rig.north()
    else if (action === 'reset') {
      if (panel.plan.active) this.stage.frame(panel.selection,panel.plan)
      else if (panel.selection.place || panel.selection.line) this.actions.run('back')
      else this.stage.frame(panel.selection,panel.plan)
    } else return false
    return true
  }

  private listen() {
    const panel = this.panel, {root,list,plan} = panel
    root.addEventListener('click',event => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-lod]')
      if (!button || button.disabled) return
      this.actions.run(button.dataset.lod!,button.dataset.value)
    })
    const input = (event: Event) => {
      const field = event.target as HTMLInputElement
      if (field.dataset.field === 'query') {
        if ((event as InputEvent).isComposing || list.query===field.value) return
        list.query = field.value
        list.count = 60
        const reframing = panel.unselect()
        panel.results()
        if (reframing) this.stage.frame(panel.selection,plan)
        const results = root.querySelector('.lod-results')
        if (results) results.scrollTop = 0
      } else if (field.dataset.field === 'until') {
        panel.body.querySelector('[data-until]')!.textContent = field.value==='100' ? '道尾' : field.value+'%'
        return
      } else if (field.dataset.field === 'at') panel.at(Number(field.value)/1000)
      else return
      this.stage.marks(list,panel.selection,plan)
    }
    root.addEventListener('input',input)
    root.addEventListener('compositionend',input)
    const profile = (event: PointerEvent) => {
      const area = (event.target as Element).closest<HTMLElement>('[data-elevation]')
      if (!area || !event.isPrimary || !panel.selection.detail) return
      if (event.type === 'pointerdown') area.setPointerCapture(event.pointerId)
      else if (!area.hasPointerCapture(event.pointerId)) return
      const bounds = area.getBoundingClientRect()
      panel.at((event.clientX-bounds.left)/bounds.width)
      this.stage.marks(list,panel.selection,plan)
    }
    root.addEventListener('pointerdown',profile)
    root.addEventListener('pointermove',profile)
    root.addEventListener('change',event => {
      const field = event.target as HTMLSelectElement
      const action = field.dataset.field
      if (!action) return
      if (action === 'sort') { list.sort = field.value as Sort; list.count = 60 }
      else if (action === 'place-side') list.placeSide = field.value === 'all' ? 'all' : field.value === 'genting' ? 'genting' : 'wanlong'
      else if (action === 'autopilot') { plan.auto = (event.target as HTMLInputElement).checked; return }
      else if (['from','to','via','until'].includes(action)) { this.actions.run(action,field.value); return }
      else return
      this.refresh(false,false)
    })
    for (const type of ['pointerover','pointerout','focusin','focusout']) {
      root.addEventListener(type,e => {
        const row = (e.target as Element).closest<HTMLElement>('.lod-row,.lod-pin')
        if (!row) return
        const key = row.dataset.key ?? row.dataset.value ?? ''
        this.stage.map.hover(type.endsWith('out') ? '' : key)
      })
    }
    document.addEventListener('keydown',e => this.keyboard(e))
  }

  private keyboard(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || this.panel.popups.dialog.open) return
    if ((e.target as Element).closest('input,select,textarea,dialog,[contenteditable]')) return
    const {panel,rig} = this
    if (e.key === 'Escape') {
      if (panel.sheet.collapsed) this.actions.run('collapse')
      else if (panel.plan.active || panel.selection.line || panel.selection.place) this.actions.run('back')
      else if (panel.sheet.expanded) this.actions.run('expand')
    } else if (e.key.toLowerCase() === 'b') this.actions.run('gear')
    else if (e.key === 'Home') this.actions.run('reset')
    else if (e.key === '+' || e.key === '=') rig.zoom(.8)
    else if (e.key === '-') rig.zoom(1.25)
    else if (e.key === 'ArrowLeft') rig.orbit(.115,0)
    else if (e.key === 'ArrowRight') rig.orbit(-.115,0)
    else if (e.key === 'ArrowUp') rig.orbit(0,.09)
    else if (e.key === 'ArrowDown') rig.orbit(0,-.09)
    else return
    e.preventDefault()
  }

  resize() {
    this.sized = true
    const {panel} = this
    this.stage.frame(panel.selection,panel.plan)
    this.stage.marks(panel.list,panel.selection,panel.plan)
  }
  pick(x: number,y: number) {
    const {panel,stage,rig} = this
    const {selection,plan} = panel
    const touch = matchMedia('(pointer:coarse)').matches
    const pad = touch ? 18 : 10
    if (selection.line && selection.detail && !plan.active) {
      const hit = stage.map.hit(x,y,pad*1.4,selection.line)
      if (!hit) { panel.popups.say('请在高亮线路上选择起点'); return }
      panel.at(hit.t)
      stage.marks(panel.list,selection,plan)
      return
    }
    const person = plan.active ? undefined : this.traffic.targets.at(x,y,rig)
    const target = person && panel.dir.lines.get(itemKey('lift' in person ? person.lift : person.run))
    if (person && target) {
      this.actions.pick(target,'lift' in person ? person.fraction : person.progress,true)
      return
    }
    const hit = stage.map.hit(x,y,pad)
    if (hit) this.actions.pick(hit.line,plan.active ? hit.t : 0)
    else if ((selection.line || selection.place) && !plan.active) this.actions.run('dismiss')
  }
  hover(x: number,y: number) {
    if (x < 0 || y < 0) { this.interact(); return }
    const hit = this.stage.map.hit(x,y,8)
    if (this.held === (hit?.line.key ?? '')) return
    this.held = hit?.line.key ?? ''
    this.canvas.classList.toggle('hot',!!hit)
    this.stage.map.hover(this.held)
  }
  interact() {
    this.canvas.classList.remove('hot')
    this.held = ''
    this.stage.map.hover('')
  }
  setActive(value: boolean) { this.active = value }
  beforeDraw(_sim: number) { /* The host advances traffic before our map pass. */ }
  update(_dt: number,sim: number) { if (this.active) this.stage.update(sim) }
}
