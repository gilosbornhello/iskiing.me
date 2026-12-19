import { km, meters, type Line, type Directory } from './domain'
import { describe, maxLegs, recommend, type Crossing, type Itinerary, type LevelLimit, type Request } from './itinerary'
import { data, diagram, esc, glyph, option, pressed, sign, tool } from './widgets'
import { clamp } from '../scene/field'
import { direction, t } from '../i18n/core'

type Mode = 'guided' | 'custom' | 'free'
const modes = {guided:'推荐路线', custom:'逐段规划', free:'自由探索'}
const levelNames = ['','初级','中级','高级','竞技 / 专家']
function title(trip: Itinerary, dir: Directory) {
  const first = dir.lines.get(trip.legs[0].key)!, last = dir.lines.get(trip.legs.at(-1)!.key)!
  const crossings = dir.id === 'chongli' ? trip.legs.filter(l => l.key === 'WY' || l.key === 'YW') : []
  if (crossings.length>1) return t('双场往返')+' · '+last.short
  if (crossings[0]?.key === 'WY') return t('万龙 → 云顶')+' · '+last.short
  if (crossings[0]?.key === 'YW') return t('云顶 → 万龙')+' · '+last.short
  if (trip.legs.length === 1) return first.short
  const lift = trip.pieces.find(p => 'loop' in p.item)
  return (lift ? dir.lines.get(lift.key)!.short : first.short)+(direction==='rtl' ? ' ← ' : ' → ')+last.short
}
function heading(trip: Itinerary, dir: Directory, options: Itinerary[]) {
  const base = title(trip,dir)
  const same = options.filter(t => title(t,dir) === base)
  if (same.length === 1) return base
  // Several descents can use the same lift and terminate at the same base.
  // Name the branch with the greatest distinction between the options.
  const key = (t: Itinerary,i: number) => t.legs[i]?.key
  const leg = trip.legs.slice(0,-1).map(({key:k},i) => ({
    key:k,count:new Set(same.map(t => key(t,i))).size,
  })).sort((a,b) => b.count-a.count)[0]
  if (!leg || leg.count === 1) return base
  const mid = dir.lines.get(leg.key)!.short
  const cross = base.indexOf(' · ')
  if (trip.legs.some(l => l.key === 'WY' || l.key === 'YW') && cross > 0) return base.slice(0,cross)+' · '+mid
  return mid+' → '+dir.lines.get(trip.legs.at(-1)!.key)!.short
}

export class Planner {
  readonly dir: Directory
  request: Request = {limit:2}
  mode: Mode = 'guided'
  target?: 'from'|'to'
  auto = false
  active = false
  index = 0
  options: Itinerary[] = []
  get trip() { return this.options[this.index] as Itinerary | undefined }
  get line() { return this.dir.lines.get(this.request.start ?? '') }
  get rating() { return (line: Line) => this.dir.net.rating(line.key) }
  get candidates() {
    return (this.target === 'to' ? this.dir.runs : [...this.dir.runs,...this.dir.lifts])
      .filter(l => this.mode === 'free' || this.rating(l) <= this.request.limit)
  }

  constructor(dir: Directory) { this.dir = dir }
  open(start?: Line, at = 0, through?: Crossing, saved?: URLSearchParams) {
    this.active = true
    this.target = undefined
    const min = start ? this.rating(start) : Math.min(...this.dir.runs.map(this.rating))
    const given = Number(saved?.get('limit'))
    const limit = clamp(Math.max(min,Number.isInteger(given) ? given || 2 : 2),1,4) as LevelLimit
    const mode = saved?.get('mode')
    this.mode = mode === 'free' || min > 4 ? 'free' : mode === 'custom' ? 'custom' : 'guided'
    const guided = this.mode === 'guided'
    const end = this.dir.lines.get(saved?.get('to') ?? '')
    const until = Number(saved?.get('until'))
    this.request = {
      limit,
      at:start ? at : 0,
      start:start?.key,
      through:guided && this.dir.id === 'chongli' && limit > 1 ? through : undefined,
      end:guided && end && end.level !== 'lift' && this.rating(end) <= limit ? end.key : undefined,
    }
    if (this.request.end && until>0 && until<1) this.request.until = clamp(until,.01,.99)
    this.auto = saved?.get('auto') === '1'
    this.rebuild()
    const legs = this.dir.net.decode(saved?.get('plan') ?? '')
    if (this.mode !== 'free' && legs.length && legs.length <= maxLegs &&
        legs.every(leg => this.dir.net.rating(leg.key) <= limit) &&
        (!start || legs[0].key === start.key && Math.abs(legs[0].start-at) < .00001) &&
        (!this.request.through || legs.some(leg => leg.key === this.request.through)) &&
        Math.abs(legs.at(-1)!.end-(this.request.until ?? 1)) < .00001 &&
        (!this.request.end || legs.at(-1)!.key === this.request.end)) {
      const id = this.dir.net.encode(legs)
      this.index = this.options.findIndex(p => this.dir.net.encode(p.legs) === id)
      if (this.index < 0) { this.options.unshift(describe(this.dir.net,legs)); this.index = 0 }
    }
  }

  private rebuild() {
    this.index = 0
    if (this.mode === 'guided') {
      this.options = recommend(this.dir.net,this.request)
      return
    }
    const line = this.line ?? this.dir.runs.find(l => this.rating(l) <= this.request.limit)
      ?? (this.mode === 'free' ? this.dir.runs[0] : undefined) ?? this.dir.lifts[0]
    if (!line) { this.options = []; return }
    this.request.start = line.key
    this.options = [describe(this.dir.net,[{key:line.key,start:this.request.at ?? 0,end:1}])]
  }

  choose(line: Line | undefined, at = 0) {
    if (this.target === 'to') {
      this.target = undefined
      this.request.end = line?.key
      this.request.until = line && at>0 && at<.995 ? clamp(at,.01,.99) : undefined
      this.rebuild()
      return
    }
    this.target = undefined
    if (line && this.rating(line) > 4) this.mode = 'free'
    if (line && this.rating(line) <= 4)
      this.request.limit = Math.max(this.rating(line),this.request.limit) as LevelLimit
    this.request.start = line?.key
    this.request.at = clamp(at,0,.985)
    this.rebuild()
  }
  private exits() {
    const last = this.trip?.legs.at(-1)
    return last ? this.dir.net.exits(last.key).filter(e =>
      (e.at-last.start)*this.dir.net.length(last.key) > 2 && this.dir.net.rating(e.to) <= this.request.limit) : []
  }
  change(action: string, value: string) {
    if (action === 'trip') { this.index = Number(value); return }
    if (action === 'autopilot') { this.auto = !this.auto; return }
    if (action === 'add' || action === 'remove') {
      const legs = this.trip?.legs.map(l => ({...l}))
      if (!legs?.length) return
      if (action === 'remove' && legs.length > 1) {
        legs.pop()
        legs.at(-1)!.end = 1
      } else if (action === 'add' && legs.length < maxLegs) {
        const e = this.exits()[Number(value)]
        if (!e) return
        legs.at(-1)!.end = e.at
        legs.push({key:e.to,start:e.enter,end:1})
      }
      this.index = 0
      this.options = [describe(this.dir.net,legs)]
      return
    }
    if (action === 'plan-mode') {
      this.mode = value as Mode
      this.request.through = undefined
      this.request.end = undefined
    }
    if (action === 'limit') {
      this.request.limit = Number(value) as LevelLimit
      if (value === '1') this.request.through = undefined
      if (this.request.end && this.dir.net.rating(this.request.end) > this.request.limit) this.request.end = undefined
      if (this.mode === 'custom' && this.trip) {
        const index = this.trip.legs.findIndex(l => this.dir.net.rating(l.key) > this.request.limit)
        if (index < 0) return
        if (index > 0) {
          const legs = this.trip.legs.slice(0,index).map(l => ({...l}))
          legs.at(-1)!.end = 1
          this.options = [describe(this.dir.net,legs)]
          return
        }
      }
    }
    if (action === 'from') {
      this.request.start = value || undefined
      this.request.at = 0
    }
    if (action === 'to') {
      this.request.end = value || undefined
      this.request.until = undefined
    }
    if (action === 'until' && this.request.end) {
      const ratio = Number(value)/100
      this.request.until = ratio>0 && ratio<1 ? ratio : undefined
    }
    if (!this.request.end) this.request.until = undefined
    if (action === 'via') this.request.through = value as Crossing || undefined
    if (this.mode !== 'free' && this.line && this.rating(this.line) > this.request.limit) {
      this.request.start = undefined
      this.request.at = 0
    }
    this.rebuild()
  }

  private field(label: string, action: string, options: string) {
    return `<div class="lod-field-line"><label class="lod-field"><span>${label}</span><select aria-label="${label}" data-field="${action}">${options}</select>${glyph('down',14)}</label>
      ${action === 'via' ? '' : tool('target','在地图选择'+label,'crosshair',{size:17,value:action})}</div>`
  }

  prompt() {
    const label = this.target === 'to' ? '点雪道定终点，点名称选道尾' : '点线路设置起点'
    return `<div class="lod-target" role="status">${glyph('crosshair',18)}
      <span>${label}</span>${tool('cancel-target','取消地图选点','close',{text:'取消',size:14})}</div>`
  }

  private controls() {
    const {start,end,through,limit,at,until} = this.request
    const guided = this.mode === 'guided', free = this.mode === 'free'
    const valid = (line: Line) => free || this.rating(line) <= limit
    const choices = [...this.dir.runs,...this.dir.lifts].filter(valid)
    const minimum = Math.min(...this.dir.runs.map(this.rating))
    const difficulty = [1,2,3,4].filter(n => n < 4 || this.dir.runs.some(l => this.rating(l) === n))
    return `<div class="lod-choice lod-modes">${Object.entries(modes).map(([k,v]) =>
      `<button type="button" ${data('plan-mode',k)} ${pressed(this.mode===k)}>${v}</button>`).join('')}</div>
      ${free ? '' : `<div class="lod-filter lod-limits" aria-label="最高难度" role="group">
      ${difficulty.map(n => `<button ${data('limit',String(n))} ${pressed(limit===n)} ${minimum>n ? 'disabled' : ''}>
        ${sign(n===1 ? 'easy' : n===2 ? 'intermediate' : n===3 ? 'advanced' : 'expert')}${levelNames[n]}</button>`).join('')}</div>`}
      <p class="lod-hint">${minimum>4 ? '本站缺少难度记录，可在自由探索中自行选择雪道。' :
        free ? '滑行中可转入岔道或坐缆车。点准星在地图上选起点。' :
        t('最高难度为{level}。点准星在地图上选点。',{level:t(levelNames[limit])})}</p>
      ${this.field('起点','from',(guided ? option('','自动选择',!start) : '')+
        choices.map(l => option(l.key,l.label+(at && l.key===start ? ' · '+Math.round(100*at)+'%' : ''),l.key===start)).join(''))}
      ${guided && this.dir.id === 'chongli' && limit > 1 ? this.field('联滑口','via',
        option('','不限方向',!through)+option('WY','山丹丹 · 万龙去云顶',through==='WY')+
        option('YW','翠菊花 · 云顶去万龙',through==='YW')) : ''}
      ${guided ? this.field('终点','to',option('','自动选择',!end)+this.dir.runs.filter(valid)
        .map(l => option(l.key,l.label,l.key===end)).join('')) : ''}
      ${guided && end ? `<label class="lod-until"><span>滑至</span>
        <input aria-label="终点在雪道上的位置" type="range" dir="ltr" min="1" max="100" step="1" data-field="until"
          value="${Math.round((until ?? 1)*100)}"><b data-until>${until ? Math.round(until*100)+'%' : '道尾'}</b></label>` : ''}`
  }

  private steps(trip: Itinerary) {
    const custom = this.mode === 'custom', next = this.exits()
    return `<div class="lod-trip-map">${diagram(this.dir,trip)}
      <div><span>● 起点</span><span>○ 终点</span><span>┄ 上山</span>
      <b>${t(this.dir.indoor ? '模拟下降 {height}' : '累计下降 {height}',{height:meters(trip.drop)})}</b></div></div>
      <ol class="lod-steps">${trip.pieces.map((p,i) => {
        const line = this.dir.lines.get(p.key)!
        return `<li><button ${data('step',String(i))}>
          <span>${sign(line.difficulty)}${esc(line.short)}${i===trip.pieces.length-1 && p.end<1 ? ' · '+Math.round(p.end*100)+'%' : ''}</span><b>${km(p.length)}</b>${glyph('right',14)}</button>
          ${p.gap >= 8 ? '<small>'+glyph('walk',13)+t('站间接续约 {distance}',{distance:meters(p.gap)})+'</small>' : ''}</li>`
      }).join('')}</ol>
      ${custom ? `<div class="lod-manual" data-next><h3>接下一段
        ${trip.legs.length > 1 ? tool('remove','撤回上一段','undo',{text:'撤回'}) : ''}</h3>
        ${trip.legs.length >= maxLegs ? '<p>已规划 '+maxLegs+' 段，可以出发了。</p>' : !next.length ?
          '<p>当前难度下没有可接续的线路。</p>' : next.map((e,i) =>
            tool('add','续接 '+this.dir.lines.get(e.to)!.label,'plus',{text:this.dir.lines.get(e.to)!.short,
              value:String(i),more:'data-at="'+Math.round(e.at*100)+'%"'})).join('')}</div>` : ''}`
  }

  render() {
    const trip = this.trip, guided = this.mode === 'guided', free = this.mode === 'free'
    return `<div class="lod-panel-head">
      ${tool('back','返回雪场','left')}<h2>联滑规划</h2>
      ${tool('share','分享当前方案','share')}${tool('areas','换雪场','earth',{text:'换雪场'})}</div>
      <div class="lod-scroll lod-inset lod-planner">
      ${this.controls()}
      ${guided ? `<div class="lod-proposals">${this.options.map((p,i) =>
        `<button ${data('trip',String(i))} ${pressed(this.index===i)}>
          <b>0${i+1}</b><span><strong>${esc(heading(p,this.dir,this.options))}</strong>
          <small>${km(p.distance)} · ${t('{n} 段下滑',{n:p.runs})} · ${t('{n} 次上山',{n:p.lifts})}</small></span>
          ${glyph(this.index === i ? 'check' : 'right',16)}</button>`).join('')}</div>` : ''}
      ${trip ? this.steps(trip) : `<div class="lod-empty">${glyph('route',28)}
        <b>未找到符合条件的路线</b><p>可调整起终点、难度或联滑方向，或在自由探索中自行转向。</p>
        ${tool('plan-reset','重置联滑条件','reset',{text:'重置条件'})}
        ${tool('plan-mode','改为自由探索','play',{text:'自由探索',value:'free'})}</div>`}
      <p class="lod-hint">按公开轨迹推算，站间接续不计入滑行距离。仅供模拟体验。</p>
      </div>
      ${trip ? `<div class="lod-launch">
        ${!free ? `<label class="lod-check"><input type="checkbox" data-field="autopilot" ${this.auto ? 'checked' : ''}>自动跟随路线，转向可接管</label>` : ''}
        <div><span data-gear></span><b>${km(trip.distance || trip.uphill)}</b>
        ${tool('go-plan','开始联滑','play',{text:free ? '自由滑行' : '开始联滑',cls:'lod-go'})}</div></div>` : ''}`
  }
}
