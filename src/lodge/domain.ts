import { isLift, itemKey, itemLevel, liftType, type Atlas, type Item, type Level, type Resort, type Vector } from '../data/resorts'
import type { GlobalSite as Site, RunInfo, LiftInfo } from '../global/site'
import { Way, clamp } from '../scene/field'
import { createNetwork, type Network } from './network'
import { regions } from './regions.generated'
import { lang, localize, tags } from '../i18n/core'

export type ResortSide = 'wanlong' | 'genting'
export type Tab = 'runs' | 'lifts' | 'places' | 'guide'
export type Gear = 'board' | 'skis'
export type Sort = 'featured' | 'long' | 'short' | 'drop' | 'slope' | 'name' | 'saved'
export type Difficulty = Exclude<Level,'lift'> | 'expert' | 'unknown'

type Feature = RunInfo | LiftInfo
export const difficulties = {
  easy: '初级', intermediate: '中级', advanced: '高级',
  expert: '专家', park: '竞技', unknown: '未分级', lift: '缆车',
}
export const sideName = (side: string) => side === 'wanlong' ? '万龙' : side === 'genting' ? '云顶' : ''
const lifts: Record<string,string> = {
  gondola:'吊厢', chair_lift:'吊椅', mixed_lift:'混合索道', cable_car:'往复式缆车',
  magic_carpet:'魔毯', 't-bar':'T 形拖牵', 'j-bar':'J 形拖牵', railway:'轨道列车', platter:'盘式拖牵',
  airlift:'模拟直升机', rope_tow:'绳索拖牵', drag_lift:'拖牵', funicular:'地面缆车',
}
const compare = new Intl.Collator(tags[lang], {numeric:true,sensitivity:'base'})
export const compact = (v: string) => v.toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g,'').replace(/[\s·/,，._'’-]/g,'')
export const meters = (value: number) => Math.round(value).toLocaleString('en-US') + (lang==='ar' ? ' م' : ' m')
export function km(value: number, decimals = 2) {
  return value < 1000 ? meters(value) : (value/1000).toFixed(decimals)+(lang==='ar'?' كم':' km')
}

function difficulty(item: Item, kind?: string) {
  if (isLift(item)) return 'lift' as const
  if (kind === 'unknown') return 'unknown' as const
  if (kind === 'expert' || kind === 'extreme' || kind === 'freeride') return 'expert' as const
  return item.level
}

export class Line {
  readonly item: Item
  readonly key: string
  readonly original: string
  readonly label: string
  readonly short: string
  readonly search: string
  readonly side: string
  readonly level: Level
  readonly difficulty: Difficulty | 'lift'
  readonly type: string
  readonly lit: boolean
  readonly indoor: boolean
  readonly distance: number
  readonly drop: number
  readonly angle: number
  readonly path: Way
  readonly spatial: Way
  readonly priority: number

  constructor(item: Item, path: Way, info: Feature | undefined, resort: Resort, indoor = false) {
    this.item = item
    this.key = itemKey(item)
    this.path = path
    this.spatial = isLift(item) ? path : new Way(path.points,true)
    this.side = info?.area ?? (resort.id === 'yunding' ? 'genting' : resort.id)
    this.level = itemLevel(item)
    this.difficulty = difficulty(item,info?.kind)
    const name = item.name.trim() || (isLift(item) ? '未命名上山线' : '未命名雪道')
    const number = !isLift(item) && !item.id.includes(' ') && !/^R\d+$/.test(item.id)
      && !/^(YW|WY)$/.test(item.id) && !name.toLowerCase().startsWith(item.id.toLowerCase()) ? item.id+' ' : ''
    this.original = number + name
    const translated = localize(name)
    this.label = number + translated
    this.short = isLift(item) ? translated : number + translated.split(/[（/(,]/)[0]
    const type = isLift(item) ? (info ? lifts[info.kind] ?? '上山线' : liftType(item)) : difficulties[this.difficulty]
    this.type = localize(type)
    this.lit = info?.lit === true
    this.indoor = indoor
    this.distance = item.length && item.length > 0 ? item.length : this.spatial.length
    const relief = Math.abs(path.points[0][1]-path.points.at(-1)![1])
    this.drop = indoor ? Math.round(relief) : isLift(item) ? Math.round(item.drop ?? relief)
      : Math.max(0,Math.round(item.top-item.bottom))
    this.angle = Math.round(Math.atan2(this.drop,path.length)*180/Math.PI)
    // Keep local trail names and codes searchable after the language changes.
    const terms = [item.id,this.original,sideName(this.side),type,this.lit ? '夜场照明' : '',!isLift(item) ? item.note : '']
    this.search = compact(terms.join(' ') + (lang==='zh' ? '' :
      [this.label,localize(sideName(this.side)),this.type,this.lit ? localize('夜场照明') : ''].join(' ')))
    const level = this.level
    const weight = level === 'intermediate' ? 5 : level === 'easy' ? 4 : level === 'advanced' ? 3 : 2
    this.priority = (isLift(item) ? 0 : weight*400) + Math.min(3000,this.distance)
      + (item.id === resort.hero || isLift(item) && item.id === resort.lift ? 1500 : 0)
      - (this.original.includes('未命名') ? 2500 : 0)
  }

  point(t: number): Vector { return this.path.get(clamp(t)*this.path.length).toArray() }

  /** Skier progress is horizontal, while the remaining trip follows the
   * surface. Reuse both arclengths without sampling the entire route again. */
  remaining(t: number) {
    const {distances:flat,length} = this.path
    const {distances:along,length:total} = this.spatial
    const position = clamp(t)*length
    let lo = 0, hi = flat.length-1
    while (hi-lo>1) {
      const i = (lo+hi)>>1
      if (flat[i] > position) hi = i
      else lo = i
    }
    const ratio = (position-flat[lo])/Math.max(.00001,flat[hi]-flat[lo])
    return Math.max(0,total-along[lo]-(along[hi]-along[lo])*ratio)
  }
}

export class Directory {
  readonly atlas: Atlas
  readonly site?: Site
  readonly net: Network
  readonly lines = new Map<string,Line>()
  readonly runs: Line[] = []
  readonly lifts: Line[] = []
  readonly resort: Resort
  readonly id: string
  readonly name: string
  readonly region: string
  readonly sides: ResortSide[]
  readonly distance: number
  readonly drop: number
  readonly high: number
  readonly low: number
  readonly indoor: boolean

  constructor(atlas: Atlas, resort: Resort, site?: Site) {
    this.atlas = atlas
    this.resort = resort
    this.site = site
    this.net = createNetwork(atlas)
    const area = site?.area
    this.id = area?.id ?? resort.id
    this.name = area?.name ?? resort.name
    this.indoor = !!area?.indoor
    this.region = this.id === 'chongli' || this.id === 'genting' || this.id === 'wanlong'
      ? '中国 · 河北 · 张家口 · 崇礼' :
      regions[this.id] || (area ? [...new Set([area.country,area.region,area.city].filter(Boolean))].join(' · ') : resort.region)
    this.sides = this.id === 'chongli' ? ['wanlong','genting'] : this.id === 'wanlong'
      ? ['wanlong'] : ['genting','yunding'].includes(this.id) ? ['genting'] : []
    for (const [key,item] of this.net.items) {
      const info = (isLift(item) ? site?.lifts : site?.runs)?.get(item.id)
      const line = new Line(item,this.net.paths.get(key)!,info,resort,this.indoor)
      this.lines.set(key,line)
      if (isLift(item)) this.lifts.push(line)
      else this.runs.push(line)
    }
    this.high = area?.top ?? Math.max(...atlas.routes.map(r => r.top))
    this.low = area?.low ?? Math.min(...atlas.routes.map(r => r.bottom))
    this.drop = this.indoor ? Math.max(0,...this.runs.map(l => l.drop)) : area?.drop ?? this.high-this.low
    this.distance = area?.km ? area.km*1000 : this.runs.reduce((sum,l) => sum+l.distance,0)
    this.runs.sort((a,b) => b.priority-a.priority)
    this.lifts.sort((a,b) => b.priority-a.priority)
  }

  geographic(point: Vector): [number,number] | undefined {
    if (this.site) return this.site.geo(point[0],point[2])
    if (this.id === 'yunding') return [115.418+point[2]/84201.274,40.948+point[0]/111052.903]
  }
  local(lon: number, lat: number): Vector {
    if (this.site) return this.site.xy(lon,lat)
    return [(lat-40.948)*111052.903,0,(lon-115.418)*84201.274]
  }
  matching(lift: boolean, sort: Sort, query: string, filter: Difficulty|'all', saved: (key:string)=>boolean) {
    const q = compact(query)
    const list = (lift ? this.lifts : this.runs).filter(l =>
      (!q || l.search.includes(q)) && (lift || filter === 'all' || filter === l.difficulty) &&
      (sort !== 'saved' || saved(l.key)))
    if (sort === 'name') list.sort((a,b) => compare.compare(a.label,b.label))
    if (sort === 'drop') list.sort((a,b) => b.drop-a.drop)
    if (sort === 'long') list.sort((a,b) => b.distance-a.distance)
    if (sort === 'short') list.sort((a,b) => a.distance-b.distance)
    if (sort === 'slope') list.sort((a,b) => b.angle-a.angle)
    return list
  }
}
