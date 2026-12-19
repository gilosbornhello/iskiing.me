import { pageTitle } from '../brand'
import { lang, localize, t } from '../i18n/core'
import type { TimeOfDay } from '../scene/world'
import { gateSheet, information, weather } from './chrome'
import type { Difficulty, Line, Tab } from './domain'
import type { PlaceFilter } from './places'
import type { Panel } from './panel'
import type { Stage } from './stage'
import type { Crossing } from './itinerary'

/** UI commands are shared by the map labels, compact selection card, and the
 * list. Only identifiers already in the local directory can open a course. */
export class Actions {
  readonly panel: Panel
  readonly stage: Stage
  readonly refresh: (keep?:boolean,frame?:boolean)=>void
  readonly camera: (action:string)=>boolean
  readonly light: (time:TimeOfDay,snow:boolean)=>void
  readonly playback: (toggle:boolean)=>boolean

  constructor(panel: Panel,stage: Stage,refresh: Actions['refresh'],camera: Actions['camera'],
    light: Actions['light'],playback: Actions['playback']) {
    this.panel = panel
    this.stage = stage
    this.refresh = refresh
    this.camera = camera
    this.light = light
    this.playback = playback
  }
  private travel(action: string, value: string) {
    const {links,dir,selection,plan,popups} = this.panel
    if (action === 'share') {
      const name = plan.active ? '联滑路线' : selection.line?.label ?? selection.place?.title ?? '雪场地图'
      void popups.share(localize(pageTitle(localize(dir.name)+' · '+localize(name))),links.href('mountain',this.panel.location()))
      return true
    }
    if (action === 'navigate') {
      const p = selection.place
      popups.show('查找地点',links.outside(p?.side ?? value,p))
      return true
    }
    let url = ''
    if (action === 'earth') url = links.href('earth')
    if (action === 'areas' || action === 'traffic') url = links.href('map',{traffic:action==='traffic',focus:value==='focus'})
    if (action === 'miniature') url = links.href('resort',{resort:'yunding'})
    if (action === 'area' && ['wanlong','genting','chongli'].includes(value)) {
      if (value === dir.id) { this.panel.clear(); this.refresh(); return true }
      url = links.href('mountain',{resort:value})
    }
    if (action === 'run' || action === 'race') {
      const line = dir.lines.get(value) ?? selection.line
      if (!line) return false
      url = links.href(action === 'race' ? 'race' : 'play',
        {route:line.key, at:line === selection.line ? selection.at.toFixed(5) : 0})
    }
    if (action === 'go-plan' && plan.trip) {
      const {route,at,plan:code,auto} = this.panel.location(true)
      url = links.href('play',{route,at,plan:code,auto:plan.mode !== 'free' && auto})
    }
    if (url) { location.assign(url); return true }
    return false
  }

  private preference(action: string, value: string) {
    const {account,dir,selection,links,popups} = this.panel
    if (action === 'favorite' || action === 'save-line') {
      const route = action === 'save-line' ? selection.line : undefined
      const saved = account.toggleFavorite({resort:dir.id,name:dir.name,route:route?.key,routeName:route?.original})
      popups.say((saved ? '已收藏 · ' : '已移除 · ')+(route?.label ?? dir.name))
      this.refresh(true,false)
    } else if (action === 'music') {
      const on = account.toggleMusic()
      popups.say(on ? '音乐已开启' : '音乐已关闭')
      this.panel.updateHeader(links.day,this.stage.labels)
    } else if (action === 'gear') {
      this.panel.swapGear()
      popups.say(links.gear === 'board' ? '已切换单板' : '已切换双板')
    }
    else if (['weather','snow','color','labels','time','playing'].includes(action)) {
      if (action === 'time' && ['day','sunset','night'].includes(value)) links.day = value as TimeOfDay
      if (action === 'snow') links.snow = !links.snow
      if (action === 'labels') this.stage.labels = !this.stage.labels
      if (action === 'color') this.stage.color = !this.stage.color
      const playing = this.playback(action==='playing')
      this.light(links.day,links.snow)
      this.panel.updateHeader(links.day,this.stage.labels)
      this.stage.marks(this.panel.list,selection,this.panel.plan)
      if (action !== 'labels' || popups.dialog.open)
        popups.show('场景与图层',weather(links.day,links.snow,this.stage.labels,this.stage.color,playing))
    } else if (action === 'close') popups.close()
    else if (action === 'about') popups.show('雪场档案',information(dir))
    else if (action === 'gates') popups.show('云龙联滑口',gateSheet())
    else return false
    return true
  }

  pick(line: Line, at = 0, detail = false): void {
    const {plan,sheet} = this.panel
    if (plan.active) {
      if (!plan.target) {
        const i = plan.trip?.legs.findIndex(l => l.key===line.key && l.start<=at && l.end>=at) ?? -1
        if (i >= 0) return this.run('step',String(i))
        this.panel.popups.say('点规划栏的准星，在地图上选起点或终点')
        return
      }
      if (!plan.candidates.includes(line)) return
      plan.choose(line,at)
      sheet.collapsed = false
      sheet.expanded = true
      this.refresh(false,true)
      return
    }
    this.panel.select(line,at,detail)
    this.refresh(true)
  }

  run(action: string, value = ''): void {
    const panel = this.panel
    const {dir,links,plan,selection:sel,list,popups,sheet} = panel
    if (this.travel(action,value) || this.preference(action,value) || this.camera(action)) return
    popups.close()
    const line = dir.lines.get(value)
    if (plan.active && (action === 'target' || action === 'cancel-target' ||
        (action === 'collapse' || action === 'planner') && plan.target)) {
      plan.target = action === 'target' && (value === 'from' || value === 'to') ? value : undefined
      sheet.collapsed = !!plan.target
      sheet.expanded = !sheet.collapsed
    } else if (action === 'pick' && line) {
      if (line === sel.line && !plan.active) panel.select(line,sel.at,true)
      else return this.pick(line)
    } else if (action === 'tab') {
      panel.clear()
      list.reset()
      list.tab = value as Tab
      sheet.expanded = list.tab === 'guide'
    } else if (action === 'expand') return sheet.toggle()
    else if (action === 'collapse') { sheet.collapsed = !sheet.collapsed; sheet.expanded = false }
    else if (action === 'back' || action === 'dismiss') {
      panel.clear()
      sheet.expanded = list.tab === 'guide'
    }
    else if (action === 'kind' || action === 'level' || action === 'clear') {
      list.count = 60
      if (action === 'kind') list.placeKind = value as PlaceFilter
      if (action === 'level') list.level = value as Difficulty|'all'
      if (action === 'clear') list.reset()
      panel.selection = {detail:false,at:0}
    } else if (action === 'search-done') {
      panel.root.querySelector<HTMLInputElement>('[data-field="query"]')?.blur()
      return
    } else if (action === 'more') {
      list.count += 60
      panel.results()
      return
    } else if (action === 'side') list.side = value === 'wanlong' ? value : 'genting'
    else if (action === 'place') {
      const p = list.places.find(p => p.id === value)
      if (p) panel.place(p)
    } else if ((action === 'start' || action === 'detail') && sel.line) {
      panel.select(sel.line,sel.at,true)
    } else if (action === 'origin') panel.at(0)
    else if (action === 'end' && sel.line) {
      this.stage.focus(sel.line.point(1))
      return
    } else if (action === 'cross') {
      const via = value === 'WY' ? 'WY' : 'YW'
      if (dir.id !== 'chongli') { location.assign(links.href('mountain',{resort:'chongli',planner:1,via})); return }
      this.openPlan(via)
      return
    } else if (action === 'gate') {
      if (dir.id !== 'chongli' || !line) {
        location.assign(links.href('mountain',{resort:'chongli',route:value}))
        return
      }
      panel.select(line)
    } else if (action === 'planner' || action === 'plan-reset') {
      if (action === 'planner' && plan.active) panel.clear()
      else { this.openPlan(undefined,action === 'plan-reset'); return }
    } else if (action === 'step') {
      sheet.expanded = false
      sheet.sync()
      this.stage.frame(sel,plan,Number(value))
      this.stage.marks(list,sel,plan)
      return
    } else if (plan.active) {
      const previous = plan.trip?.legs.length ?? 0
      const {start,end,through} = plan.request
      plan.change(action,value)
      if (action === 'limit') {
        const removed = [start && start !== plan.request.start && '起点',
          end && !plan.request.end && '终点',through && !plan.request.through && '联滑口'].filter(Boolean)
        if (removed.length) {
          const separator = lang==='ar' ? '، ' : lang==='zh'||lang==='ja' ? '、' : ', '
          popups.say(t('{items}超出难度，已重设',{items:removed.map(value => t(String(value))).join(separator)}))
        }
        else if (plan.mode === 'custom' && previous > (plan.trip?.legs.length ?? 0))
          popups.say(t('后续路线超出难度，保留前 {n} 段',{n:plan.trip!.legs.length}))
      }
      this.refresh(['add','remove','trip','until'].includes(action))
      if (action === 'add' || action === 'remove')
        panel.root.querySelector('[data-next]')?.scrollIntoView({block:'nearest'})
      return
    } else return
    this.refresh(action === 'dismiss' || action === 'collapse')
  }

  private openPlan(via?: Crossing, reset = false) {
    const {selection,plan,sheet,dir,links} = this.panel
    const line = reset || via ? undefined : selection.line
    const gate = line?.key === 'WY' || line?.key === 'YW' ? line.key : undefined
    if (gate && dir.id !== 'chongli') {
      location.assign(links.href('mountain',{resort:'chongli',planner:1,via:gate}))
      return
    }
    plan.open(gate ? undefined : line,line ? selection.at : 0,via ?? gate)
    sheet.collapsed = false
    sheet.expanded = true
    this.refresh()
  }
}
