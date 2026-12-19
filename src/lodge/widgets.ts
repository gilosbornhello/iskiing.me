import { localize } from '../i18n/core'
import { createElement, type IconNode, Heart, Share2, Utensils, Coffee, Hotel, Ticket, Phone, Footprints,
  Earth, Compass, PanelLeftClose, PanelLeftOpen, ArrowUpDown, ArrowDownRight, ArrowUpRight,
  FlagTriangleRight, ExternalLink, Waypoints, Crosshair, BusFront, Bookmark, BookOpen, Crown,
  Undo2, TrainFront, MapPinCheck, Copy, Check, Gauge, MousePointerClick, ListOrdered, MapPinned,
  CalendarDays, Send, Milestone, MountainSnow, ArrowDown, MoveVertical, ChevronDown, Clock3 } from 'lucide'
import { icon, type Glyph } from '../ui/icons'
import { isLift, type Vector } from '../data/resorts'
import { clamp } from '../scene/field'
import { difficulties, type Directory, type Line } from './domain'
import { sources, type Place, type Source } from './places'
import type { Itinerary } from './itinerary'

const extra = {
  heart: Heart, share: Share2, meal: Utensils, coffee: Coffee, hotel: Hotel, ticket: Ticket, phone: Phone,
  walk: Footprints, earth: Earth, compass: Compass, collapse: PanelLeftClose, reopen: PanelLeftOpen,
  sort: ArrowUpDown, fall: ArrowDownRight, rise: ArrowUpRight, finish: FlagTriangleRight, out: ExternalLink,
  points: Waypoints, crosshair: Crosshair, bus: BusFront, save: Bookmark, book: BookOpen, crown: Crown,
  undo: Undo2, train: TrainFront, mark: MapPinCheck, duplicate: Copy, yes: Check, race: Gauge,
  cursor: MousePointerClick, order: ListOrdered, guide: MapPinned, date: CalendarDays, send: Send,
  milestone: Milestone, peak: MountainSnow, descent: ArrowDown, vertical: MoveVertical, dropdown: ChevronDown,
  clock: Clock3,
} satisfies Record<string,IconNode>
export type SymbolName = Glyph | keyof typeof extra
export const placeGlyph = {
  food:'meal',cafe:'coffee',hotel:'hotel',service:'ticket',spot:'peak',station:'cable',
} satisfies Record<Place['kind'],SymbolName>
const glyphs = new Map<string,string>()
export function glyph(name: SymbolName, size = 18) {
  const id = name+size, hit = glyphs.get(id)
  if (hit) return hit
  const output = name in extra ? createElement(extra[name as keyof typeof extra],{
    width:size,height:size,'aria-hidden':'true','stroke-width':1.9,
  }).outerHTML : icon(name as Glyph,size)
  glyphs.set(id,output)
  return output
}

const entities: Record<string,string> = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
export const esc = (text: unknown) => String(text).replace(/[&<>"']/g,ch => entities[ch])
export const pressed = (active: boolean) => 'aria-pressed="'+active+'"'
export function accessible(title: string, text?: string) {
  return text && !title.includes(text) ? text+' · '+title : title
}
export const data = (action: string, value?: string) =>
  'data-lod="'+action+'"'+(value === undefined ? '' : ' data-value="'+esc(value)+'"')

export function tool(action: string, title: string, name: SymbolName, opts: {
  text?: string, value?: string, size?: number, on?: boolean, cls?: string, more?: string,
} = {}) {
  title = localize(title)
  const text = opts.text && localize(opts.text)
  return `<button type="button" class="lod-tool ${opts.text ? 'lod-labeled' : ''} ${opts.cls ?? ''}" ${data(action,opts.value)}
    title="${esc(title)}" aria-label="${esc(accessible(title,text))}" ${opts.on === undefined ? '' : pressed(opts.on)} ${opts.more ?? ''}>
    ${glyph(name,opts.size)}${text ? '<span>'+esc(text)+'</span>' : ''}</button>`
}
export function external(url: string, title: string, cls = 'lod-link') {
  return `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(localize(title))}${glyph('out',13)}</a>`
}
export function citations(refs: Source[], osm?: string) {
  return `<div class="lod-links">${refs.map(ref => {
    const [title,url] = typeof ref === 'string' ? sources[ref] : ref
    return external(url,title)
  }).join('')}
    ${osm ? external('https://www.openstreetmap.org/'+osm,'OSM · 地图位置') : ''}</div>`
}
export function sign(level: Line['difficulty'], title = false) {
  const text = localize(difficulties[level])
  const shape = level === 'lift' ? glyph('cable',16) : '<i></i>'
  return `<span data-grade="${level}" class="lod-sign" aria-label="${text}" role="img">${shape}${title ? text : ''}</span>`
}
export function option(value: string, title: string, active: boolean) {
  return `<option value="${esc(value)}" ${active ? 'selected' : ''}>${esc(localize(title))}</option>`
}
export function meter(count: string, label: string) {
  return `<div><b>${esc(count)}</b><span>${esc(localize(label))}</span></div>`
}

/** Sample by the same clock used for gameplay so the point under a finger
 * and the dot on the terrain refer to the same location. */
export function profile(line: Line, at?: number) {
  const small = at === undefined
  const width = small ? 68 : 310, height = small ? 25 : 72
  const count = small ? 24 : 128
  const y = Array.from({length:count+1},(_,i) => line.point(i/count)[1])
  const min = Math.min(...y), max = Math.max(...y)
  const scale = (height-6)/Math.max(small ? 26 : 4,max-min)
  const py = (sample: number) => Number((height-3-(sample-min)*scale).toFixed(1))
  const d = y.map((sample,i) => (i ? 'L' : 'M') + (i/count*width).toFixed(1)+' '+py(sample)).join('')
  const x = clamp(at ?? 0)*width
  const guides = small ? '' :
    `<path d="M0 18h310M0 36h310M0 54h310" fill="none" stroke="currentColor" stroke-opacity=".15" stroke-dasharray="3,4"/>`
  const cursor = small ? '' : `<path data-at-line d="M${x} 0V72" stroke="currentColor" stroke-width="1.5"/>
    <circle data-at-dot cx="${x}" cy="${py(line.point(at)[1])}" r="4.7" fill="currentColor" stroke="white" stroke-width="2"/>`
  return `<svg class="lod-profile${small ? '' : ' lod-profile-wide'}" aria-hidden="true"
    viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" data-grade="${line.difficulty}">
    ${guides}<path d="${d}V${height}H0Z" fill="currentColor" fill-opacity=".13"/>
    <path d="${d}" fill="none" stroke="currentColor" stroke-width="${small ? 1.7 : 2.25}" stroke-linejoin="round" stroke-linecap="round"/>
    ${cursor}</svg>`
}

/** North-up route preview. Keep the same scale on both axes, and show the
 * exact partial legs, including lift rides and uncounted station transfers. */
export function diagram(dir: Directory, trip: Itinerary) {
  const points = trip.pieces.flatMap(p => p.points)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const [n,,e] of points) {
    minX = Math.min(minX,e)
    maxX = Math.max(maxX,e)
    minY = Math.min(minY,-n)
    maxY = Math.max(maxY,-n)
  }
  const k = Math.min(302/Math.max(100,maxX-minX),117/Math.max(68,maxY-minY))
  const ox = 170 - (maxX+minX)*k/2, oy = 78 - (maxY+minY)*k/2
  const xy = ([n,,e]: Vector) => [(ox+e*k).toFixed(1),(oy-n*k).toFixed(1)]
  const stroke = (list: Vector[], skip: number) => 'M' +
    list.filter((_,i) => i%skip === 0 || i === list.length-1).map(p => xy(p).join(',')).join('L')
  const back: string[] = []
  for (const {path} of dir.lines.values()) {
    if (path.points.some(([n,,e]) => e >= minX-120/k && e <= maxX+120/k && -n >= minY-88/k && -n <= maxY+88/k))
      back.push(stroke(path.points,Math.max(1,Math.ceil(path.points.length/45))))
  }
  const lines = trip.pieces.map((p,i) => {
    const line = dir.lines.get(p.key)!, last = trip.pieces[i-1]?.points.at(-1)
    const connector = last ? `<path d="M${xy(last)}L${xy(p.points[0])}" stroke="#607d8f" stroke-width="1.7" stroke-dasharray="2,4"/>` : ''
    const d = stroke(p.points,1)
    return `${connector}<g data-grade="${line.difficulty}"><path d="${d}" fill="none" stroke="white" stroke-width="5.8"/>
      <path d="${d}" stroke="currentColor" stroke-width="3.5" fill="none" ${isLift(p.item) ? 'stroke-dasharray="5,5"' : ''}/></g>`
  }).join('')
  const dots = trip.pieces.slice(1).map(({points}) => {
    const [x,y] = xy(points[0])
    return `<circle cx="${x}" cy="${y}" r="2.75" fill="#0c2139" stroke="white" stroke-width="1.25"/>`
  }).join('')
  const [x,y] = xy(points[0]), [a,b] = xy(points.at(-1)!)
  return `<svg class="lod-diagram" viewBox="0 0 340 156" role="img" aria-label="线路俯视图，正北向上">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${back.join('')}" stroke="#9db5c6" stroke-opacity=".54" stroke-width="1.05"/>
      ${lines}${dots}<circle cx="${x}" cy="${y}" r="5.4" fill="#0c2139" stroke="white" stroke-width="2"/>
      <circle cx="${a}" cy="${b}" r="5.2" fill="white" stroke="#0c2139" stroke-width="2.8"/>
    </g>
    <path d="M18 20l-5 13 5-3 5 3z" fill="#0c2139"/><text x="18" y="16" text-anchor="middle" fill="#0c2139" font-size="10" font-weight="800">N</text>
  </svg>`
}
