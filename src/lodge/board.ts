import { pageTitle } from '../brand'
import { localize, register, type Lexicon } from '../i18n/core'
import { itemKey, resort } from '../data/resorts'
import { getGlobal } from '../global/site'
import { hasModel, villageFile } from '../data/series'
import type { CameraRig } from '../scene/camera'
import type { Mountain } from '../scene/world'
import type { Traffic } from '../scene/traffic'
import { Actions } from './actions'
import { Directory, type Sort } from './domain'
import { Panel, type Account } from './panel'
import { featuredPlaces, mapPlaces, places, type Place, type Stop } from './places'
import { Stage, type Selection } from './stage'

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
  private openingGuide = false

  constructor(world: Mountain,rig: CameraRig,traffic: Traffic,account: Account) {
    this.rig = rig
    this.traffic = traffic
    this.playing = !rig.reduced
    const dir = new Directory(world.atlas,resort,getGlobal(world.atlas))
    document.title = localize(pageTitle(dir.name+' · 雪场地图'))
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
    if (dir.site && villageFile(dir.id)) this.readLayer(world)
  }

  // An editorial guide and the map can arrive in either order. Do not steal
  // focus from an active search or follow a deep link after a new selection.
  private addPlaces(rows:Place[],initial:Selection,editorial=false) {
    const panel=this.panel, {list}=panel
    list.places.splice(editorial?0:list.stop?.items.length??0,0,...rows)
    if(!panel.plan.active && panel.selection===initial && !initial.line && !initial.place && !list.query){
      const target=rows.find(p=>p.id===panel.links.params.get('poi'))
      if(target){
        list.tab='places'
        panel.place(target)
        this.refresh()
        return
      }
    }
    const count=panel.root.querySelector('[data-lod=tab][data-value=places] small')
    if(count)count.textContent=String(list.places.length)
    if(panel.plan.active)return
    if(list.tab==='guide')this.refresh(true,false)
    if(list.tab==='places'){
      const filters=panel.body.querySelector('[data-place-filter]')
      if(filters)filters.innerHTML=list.placeFilters()
      panel.results()
      this.stage.marks(list,panel.selection,panel.plan)
      document.dispatchEvent(new Event('iskiing:invalidate'))
    }
  }

  /** Optional detail. Do not delay the slope map on a slow connection. */
  private readLayer(world:Mountain) {
    const panel=this.panel,{dir,list,selection:initial}=panel
    void import('./settlement').then(async m=>{
      const layer=await m.readVillage(dir.id)
      if(!layer)return
      const rows=mapPlaces(dir,world.field,layer.places??[])
      const added=m.settlement(world,dir,[...list.places,...rows],layer.features)
      if(rows.length)this.addPlaces(rows,initial)
      if(!added)return
      const {selection,plan}=panel
      if(selection.place?.roof && !plan.active && this.sized)this.stage.frame(selection,plan)
      if(list.tab==='places'||selection.place)this.stage.marks(list,selection,plan)
      document.dispatchEvent(new CustomEvent('iskiing:invalidate',{detail:{shadows:true}}))
    }).catch(()=>{
      if(list.tab==='places'||panel.links.params.get('poi')?.startsWith('map-'))
        panel.popups.say('部分地点未载入，仍可查看雪道和上山线')
    })
  }

  private readGuide(world: Mountain) {
    const panel=this.panel,{dir,selection:initial}=panel
    const guides=import.meta.glob<{default:Stop,translations:Lexicon}>('./stops/*.ts')
    const load=guides['./stops/'+dir.id+'.ts']
    if(!load)return
    void load().then(({default:stop,translations})=>{
      // The source names stay intact for searches and lift matching. Only
      // this resort's editorial copy travels with its optional guide.
      register(translations)
      panel.list.stop=stop
      this.addPlaces(featuredPlaces(dir,world.field,stop),initial,true)
    }).catch(()=>{
      if(panel.links.params.get('poi'))panel.popups.say('地点资料暂未载入，请稍后再试')
    })
  }

  // Keep the regional stories and official links off the initial map load.
  private guideIfNeeded() {
    const {list,dir,plan,selection}=this.panel
    if(list.tab!=='guide'||list.spotlight||this.openingGuide||plan.active||selection.place||!hasModel(dir.id))return
    this.openingGuide=true
    void Promise.all([import('./spotlight'),import('../data/world-program').then(m=>m.ensureProgram(dir.id))]).then(([{spotlight}])=>{
      list.spotlight=spotlight
      if(list.tab==='guide'&&!plan.active&&!this.panel.selection.place)this.refresh(true,false)
    }).catch(()=>{/* Basic map guide is available even if the optional chunk fails. */})
      .finally(()=>{this.openingGuide=false})
  }

  private refresh(keep = false, frame = true) {
    const panel = this.panel
    this.guideIfNeeded()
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
