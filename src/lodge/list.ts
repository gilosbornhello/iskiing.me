import { isLift } from '../data/resorts'
import { difficulties, km, meters, sideName, type Difficulty, type Directory, type Line, type ResortSide, type Sort, type Tab } from './domain'
import { citations, data, esc, external, glyph, meter, option, placeGlyph, pressed, profile, sign, tool } from './widgets'
import { categories, findPlaces, type Place, type PlaceFilter, type Stop } from './places'
import { guide } from './guide'
import { localize, t } from '../i18n/core'
import { trailNote } from '../ui/labels'

const sorts = {featured:'推荐顺序', long:'距离最长', short:'距离最短', drop:'高差最大', slope:'均坡最陡', name:'按名称', saved:'已收藏'}
const filters: Difficulty[] = ['easy','intermediate','advanced','expert','park','unknown']
export class Listing {
  readonly dir: Directory
  readonly places: Place[]
  readonly saved: (key:string)=>boolean
  readonly types: Difficulty[]
  stop?: Stop
  spotlight?: typeof import('./spotlight').spotlight
  tab: Tab = 'runs'
  query = ''
  sort: Sort = 'featured'
  level: Difficulty|'all' = 'all'
  placeKind: PlaceFilter = 'all'
  placeSide: ResortSide|'all' = 'all'
  side: ResortSide
  count = 60
  constructor(dir: Directory, places: Place[], saved: (key:string)=>boolean) {
    this.dir = dir
    this.places = places
    this.saved = saved
    this.side = dir.sides[0] ?? 'genting'
    this.types = filters.filter(k => dir.runs.some(l => l.difficulty === k))
  }
  reset() {
    this.query = ''
    this.level = this.placeKind = this.placeSide = 'all'
    this.sort = 'featured'
    this.count = 60
  }
  get lines() { return this.dir.matching(this.tab === 'lifts',this.sort,this.query,this.level,this.saved) }
  get points() { return findPlaces(this.places,this.placeKind,this.query,this.placeSide) }
  chrome() {
    const {dir,tab} = this
    const names = {runs:'雪道',lifts:'上山',places:'地点',guide:'指南'}
    const count = {runs:dir.runs.length,lifts:dir.lifts.length,places:this.places.length,guide:0}
    const distance = dir.distance < 1000 ? meter(String(Math.round(dir.distance)),'图上道长 m') :
      meter((dir.distance/1000).toFixed(dir.distance < 10000 ? 2 : 1),'图上道长 km')
    return `<div class="lod-stats">
      <div class="lod-meters">${distance}${meter(String(Math.round(dir.drop)),dir.indoor ? '模拟高差 m' : '总高差 m')}${meter(String(dir.lifts.length),'上山线')}</div>
      ${tool('traffic','交通站点与地图','train',{text:'交通',size:16})}</div>
      <nav class="lod-tabs" aria-label="雪场资料">
      ${(Object.keys(names) as Tab[]).map(k => `<button ${data('tab',k)} ${pressed(tab===k)}>${names[k]}${count[k] ? '<small>'+count[k]+'</small>' : ''}</button>`).join('')}</nav>
      ${tab === 'guide' ? `<div class="lod-scroll" data-guide="${this.side}">${guide(dir,this.side,this.stop,this.spotlight?.(dir,this.places))}</div>` : this.search() +
        '<div class="lod-scroll lod-results" aria-label="查询结果"></div>'}`
  }
  placeFilters() {
    return Object.entries({all:'全部',...categories}).filter(([k]) => k === 'all' || this.places.some(p => p.kind===k))
      .map(([k,v]) => `<button ${data('kind',k)} ${pressed(k===this.placeKind)}>${v}</button>`).join('')
  }
  private search() {
    const poi = this.tab === 'places'
    const hint = poi ? '搜索餐饮、住宿或地标' : this.tab === 'lifts' ? '搜索上山线' : '搜索雪道或编号'
    const filter = this.tab === 'runs' ? `<div class="lod-filter" role="group" aria-label="难度">
      <button ${data('level','all')} ${pressed(this.level==='all')}>全部</button>
      ${this.types.map(level => `<button ${data('level',level)} ${pressed(this.level===level)}>
        ${sign(level)}${difficulties[level]}</button>`).join('')}</div>` :
      poi ? `<div class="lod-filter" data-place-filter role="group" aria-label="地点类别">${this.placeFilters()}</div>` : ''
    const options = poi ? [option('all','两个雪场',this.placeSide==='all'),
      ...this.dir.sides.map(s => option(s,sideName(s),s===this.placeSide))] :
      Object.entries(sorts).filter(([k]) => k !== 'slope' || this.tab === 'runs').map(([k,v]) => option(k,v,k===this.sort))
    const select = poi && this.dir.sides.length !== 2 ? '' :
      `<label class="lod-pick"><select data-field="${poi ? 'place-side' : 'sort'}" aria-label="${poi ? '所属雪场' : '线路排序'}">${options.join('')}</select>${glyph('down',13)}</label>`
    return `<div class="lod-controls">${filter}<div class="lod-search">
      <label>${glyph('search',16)}<input type="search" autocomplete="off" autocapitalize="off" enterkeyhint="search"
        data-field="query" placeholder="${hint}" aria-label="${hint}" value="${esc(this.query)}" maxlength="80"></label>
      ${select}<button class="lod-done" ${data('search-done')} aria-label="结束搜索输入">完成</button></div></div>`
  }
  render(selected?: Line) {
    const rows = this.tab === 'places' ? this.points : this.lines
    if (this.tab === 'lifts' && !this.dir.lifts.length)
      return `<div class="lod-empty">${glyph('cable',24)}<b>本站暂无上山线记录</b><p>可直接从已收录的雪道出发。</p>
      ${tool('tab','查看雪道','route',{text:'查看雪道',value:'runs'})}</div>`
    if (!rows.length) return `<div class="lod-empty">${glyph('search',25)}
      <b>${this.sort === 'saved' ? '当前条件下暂无收藏' : '没有匹配的结果'}</b>
      ${tool('clear','重置筛选','reset',{text:'重置筛选'})}</div>`
    return rows.slice(0,this.count).map(row => 'path' in row ? this.line(row,row === selected) : this.place(row)).join('') +
      (rows.length > this.count ? tool('more','显示更多','down',{text:'再看 '+Math.min(60,rows.length-this.count)+' 条',cls:'lod-more'}) : '')
  }
  private line(line: Line, active: boolean) {
    const lift = line.level === 'lift'
    const command = t(lift ? '乘坐{line}' : '滑行{line}',{line:line.label})
    return `<div class="lod-row${active ? ' lod-active' : ''}" data-key="${esc(line.key)}" data-grade="${line.difficulty}">
      <button class="lod-main" ${data('pick',line.key)} ${pressed(active)} title="${esc(line.label)}">
        <span class="lod-row-body">
          <b>${sign(line.difficulty)}<span>${esc(line.label)}</span>${this.saved(line.key) ? glyph('heart',13) : ''}</b>
          <small>${km(line.distance)}<i></i>${glyph(lift ? 'rise' : 'fall',12)}${meters(line.drop)}
            <i></i>${lift ? esc(line.type) : t(line.indoor ? '模拟 {angle}°' : '均坡 {angle}°',{angle:line.angle})}${line.lit ? glyph('moon',12) : ''}</small>
        </span>${profile(line)}
      </button>${tool('run',command,lift ? 'cable' : 'play',{value:line.key,size:lift ? 17 : 14,cls:'lod-play'})}
    </div>`
  }
  private place(p: Place) {
    const title = [sideName(p.side),p.location].filter(Boolean).map(localize).join(' · ')
    return `<button class="lod-place" ${data('place',p.id)}>
      <span class="lod-place-glyph ${p.kind}">${glyph(placeGlyph[p.kind],18)}</span>
      <span class="lod-row-body"><b>${esc(p.title)}</b><small>${esc(title)}</small></span>
      ${p.position ? p.reference && !p.osm ? '<em>站区</em>' : glyph('pin',16) : '<em>查名称</em>'}
    </button>`
  }
}

export function summary(line: Line, saved: boolean) {
  const lift = line.level === 'lift'
  return `<div class="lod-brief">
    <button ${data('detail')} class="lod-brief-name">
      ${sign(line.difficulty,true)}<b>${esc(line.label)}</b>${glyph('right',14)}</button>
    ${tool('save-line',saved ? '取消收藏线路' : '收藏线路','heart',{on:saved,size:17})}
    ${tool('share','分享起点','share',{size:17})}
    ${tool('dismiss','取消选择','close',{size:18})}
  </div><div class="lod-brief-action">
    <small>${km(line.distance)} · ${line.indoor ? t('模拟')+' ' : ''}${lift ? '↑' : '↓'}${meters(line.drop)}
      <span> · ${lift ? esc(line.type) : line.angle+'°'}</span></small>
    ${tool('start','选择起点','crosshair',{text:'选点',size:15})}
    <span data-gear></span>
    ${tool('run',lift ? '从这里上山' : '从这里滑行',lift ? 'cable' : 'play',{text:lift ? '上山' : '滑行',size:14,cls:'lod-go'})}
  </div>`
}

export function startPanel(line: Line, dir: Directory, saved: boolean) {
  const lift = isLift(line.item)
  const info = dir.site?.runs.get(line.item.id)
  const rope = dir.site?.lifts.get(line.item.id)
  const meta = lift ? rope : info
  const actionName=lift?(line.item.flight?'模拟起飞':line.item.surface?'地面上山':'乘坐缆车'):'出发'
  const refs = meta?.refs.filter(r => /^[wnr]\d+$/.test(r)).slice(0,4).map(ref => {
    const kind = ref[0] === 'w' ? 'way' : ref[0] === 'n' ? 'node' : 'relation'
    return external('https://www.openstreetmap.org/'+kind+'/'+ref.slice(1),'OSM '+ref)
  })
  const detail = isLift(line.item)
    ? [line.type,rope?.seats && t('{n} 人座',{n:rope.seats}),rope?.duration && t('约 {n} 分钟',{n:Math.round(rope.duration/60)})].filter(Boolean).join(' · ')
    : [t(line.indoor ? '模拟均坡 {angle}°' : '均坡 {angle}°',{angle:line.angle}),line.item.width && t('标注宽度 {width}',{width:meters(line.item.width)}),line.lit && t('地图标有照明')].filter(Boolean).join(' · ')
  return `<div class="lod-panel-head">
    ${tool('back','返回线路列表','left')}<h2>选择起点</h2>
    ${tool('save-line',saved ? '取消收藏线路' : '收藏线路','heart',{on:saved})}${tool('share','分享起点','share',{text:'分享'})}</div>
    <div class="lod-scroll lod-inset lod-pick-start">
      <h2 class="lod-title">${sign(line.difficulty,true)}${esc(line.label)}</h2>
      <p class="lod-address">${esc(localize(detail))}</p>
      <div class="lod-elevation">
        <div class="lod-between"><b data-height></b><span data-remain></span></div>
        <div data-elevation></div>
        <input type="range" dir="ltr" data-field="at" min="0" max="985" step="1" value="0" aria-label="沿线路移动起点">
        <div class="lod-between" dir="ltr"><span dir="auto">${t(lift ? '下站' : '起点')} · ${meters(line.point(0)[1]+dir.atlas.datum)}</span>
          <span dir="auto">${t(lift ? '上站' : '终点')} · ${meters(line.point(1)[1]+dir.atlas.datum)}</span></div>
      </div>
      <p class="lod-hint">点剖面、拖动滑杆，或直接点选山上的高亮线路。</p>
      <div class="lod-guide-prompt">
        ${tool('origin','回到线路开头','reset',{text:'回到起点'})}
        ${tool('planner','从这里规划联滑','points',{text:'从这里联滑'})}
      </div>
      <div data-connections></div>
      ${!isLift(line.item) && line.item.note ? '<p class="lod-hint">'+esc(trailNote(line.item.note))+'</p>' : ''}
      ${refs?.length ? '<div class="lod-links">'+refs.join('')+'</div>' : citations(['osm'])}
    </div>
    <div class="lod-launch"><div>
      <span data-gear></span>
      ${lift ? '' : tool('race','旗门挑战','race',{text:'旗门挑战',size:16})}
      ${tool('run',lift ? actionName : '从这里滑行',lift ? 'cable' : 'play',{text:actionName,cls:'lod-go',size:15})}
    </div></div>`
}

export function connections(line: Line, dir: Directory, at: number) {
  const options = dir.net.exits(line.key).filter(e => (e.at-at)*line.path.length > 2)
  return options.length ? '<h3>前方可换乘</h3><div class="lod-inline-list">'+[...new Set(options.map(e => e.to))].map(key =>
    tool('pick','查看 '+dir.lines.get(key)!.label,'right',{value:key,text:dir.lines.get(key)!.short,size:12,cls:'lod-inline'})).join('')+'</div>' : ''
}
