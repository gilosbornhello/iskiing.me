import { Vector3 } from 'three'
import { localize, t as tr } from '../i18n/core'
import type { CameraRig } from '../scene/camera'
import type { Vector } from '../data/resorts'
import type { Directory, Line } from './domain'
import type { Place } from './places'
import { accessible, esc, glyph, placeGlyph, sign } from './widgets'
import type { Itinerary } from './itinerary'

export interface Marker {
  id: string
  action: string
  position: Vector[]
  title: string
  text: string
  cls: string
}
export function linePins(lines: Line[], dir: Directory, bridges = false) {
  return lines.map(line => {
    const at = dir.resort.anchors?.[line.key] ?? .5
    const cross = dir.id === 'chongli' && (line.key === 'WY' || line.key === 'YW')
    const label = cross ? tr(line.key === 'WY' ? '万龙 → 云顶' : '云顶 → 万龙') : line.short
    const points = cross && bridges ? [0,.45,1] : [at,.32,.7,.18,.83]
    return {id:line.key,action:'pick',title:line.label,position:points.map(f => line.point(f)),
      text:(cross ? glyph('swap',14) : sign(line.difficulty))+'<b>'+esc(label)+'</b>',
      cls:cross ? 'cross' : line.level === 'lift' ? 'lift' : 'run'}
  })
}
export function placePins(list: Place[]) {
  const groups = new Map<string,Place[]>()
  for (const p of list) {
    if (!p.position) continue
    const key = p.anchor ?? p.id, group = groups.get(key) ?? []
    group.push(p)
    groups.set(key,group)
  }
  return [...groups.values()].map(group => {
    const p = group[0]
    const count = group.length > 1 ? '<em>'+group.length+'</em>' : ''
    const anchor: Vector = [...p.position!]
    if (p.roof) anchor[1] = p.roof.peak+1
    return {id:p.id,action:'place',position:[anchor],title:group.map(e => e.title).join(' · '),
      text:glyph(placeGlyph[p.kind],14)+'<b>'+esc(localize(p.title))+'</b>'+count,cls:'place '+p.kind}
  })
}
export function endPins(line: Line, t: number) {
  const lift = line.level === 'lift'
  return [
    {id:line.key,action:'start',position:[line.point(t)],title:tr('调整{line}出发点',{line:line.label}),
      text:glyph('flag',14)+tr(lift ? (t === 0 ? '下站' : '乘坐点') : '起滑点'),cls:'start'},
    {id:line.key,action:'end',position:[line.point(1)],title:tr(lift ? '{line}上站' : '{line}终点',{line:line.label}),
      text:glyph('finish',14)+tr(lift ? '上站' : '终点'),cls:'finish'},
  ]
}
export function planPins(trip: Itinerary, dir: Directory) {
  return trip.pieces.map(({key,points},i) => {
    const label = dir.lines.get(key)!.short
    return {id:String(i),action:'step',position:[points[0],points[Math.floor(points.length/2)]],
      title:label,text:'<em>'+(i+1)+'</em><b>'+esc(label)+'</b>',cls:'waypoint'}
  })
}

type Rect = {left:number,top:number,right:number,bottom:number}
const v = new Vector3()
interface Pin {marker: Marker, el: HTMLButtonElement, width: number, height: number, last?: Vector}
const overlap = (a: Rect,b: Rect) => a.left < b.right+8 && a.right > b.left-8 && a.top < b.bottom+6 && a.bottom > b.top-6

export class Pins {
  private readonly rig: CameraRig
  private readonly layer = document.createElement('div')
  private list: Pin[] = []
  private blockers: HTMLElement[] = []
  constructor(host: HTMLElement, rig: CameraRig) {
    this.rig = rig
    this.layer.className = 'lod-pins'
    host.append(this.layer)
  }

  set(markers: Marker[]) {
    const fragment = document.createDocumentFragment()
    this.list = markers.slice(0,160).map(marker => {
      const el = document.createElement('button')
      el.className = 'lod-pin '+marker.cls
      el.type = 'button'
      el.dataset.lod = marker.action
      el.dataset.value = marker.id
      el.title = localize(marker.title)
      el.innerHTML = marker.text
      el.setAttribute('aria-label',accessible(el.title,el.textContent || undefined))
      fragment.append(el)
      return {marker,el,width:0,height:0}
    })
    this.layer.replaceChildren(fragment)
    this.blockers = [...document.querySelectorAll<HTMLElement>('.lod-avoid')]
    // Measure once in a batch. Per-frame layout reads on every tag would
    // dominate a mobile WebView during a two-finger camera move.
    for (const pin of this.list) {
      pin.width = pin.el.offsetWidth
      pin.height = pin.el.offsetHeight
    }
    this.layer.style.visibility = 'hidden'
  }

  update() {
    const used: Rect[] = this.blockers.filter(el => !el.hidden).map(el => el.getBoundingClientRect())
    const small = this.rig.small || this.rig.short, max = small ? 8 : 19
    let placed = 0
    for (const pin of this.list) {
      const {marker,el} = pin
      const positions = pin.last ? [pin.last,...marker.position] : marker.position
      let shown = false
      const special = marker.cls !== 'run' && marker.cls !== 'lift'
      const stem = small ? 9 : 12
      if (placed < max) positionsLoop: for (const p of positions) {
        this.rig.project(p,v)
        if (v.z > 1 || v.z < -1) continue
        const x = (v.x+1)*innerWidth/2, y = (1-v.y)*innerHeight/2
        if (x < 5 || x > innerWidth-5 || y < 5 || y > innerHeight-5) continue
        const nudge = Math.max(0,Math.floor(pin.width/2)-12)
        for (const shift of (special ? [0,nudge,-nudge] : [0])) {
          const center = x + shift
          const left = center-pin.width/2, right = center+pin.width/2
          if (left < 6 || right > innerWidth-6) continue
          for (const below of (special ? [false,true] : [false])) {
            const top = below ? y+stem : y-stem-pin.height
            const bounds = {left,right,top,bottom:top+pin.height}
            if (top < 8 || bounds.bottom > innerHeight-6 || used.some(b => overlap(bounds,b))) continue
            if (this.rig.isOccluded(p)) continue positionsLoop
            used.push(bounds)
            pin.last = p
            el.style.transform = 'translate3d('+Math.round(left)+'px,'+Math.round(top)+'px,0)'
            el.style.setProperty('--nudge',shift+'px')
            el.classList.toggle('lod-below',below)
            shown = true
            placed++
            break positionsLoop
          }
        }
      }
      if (!shown) pin.last = undefined
      el.hidden = !shown
    }
    this.layer.style.visibility = ''
  }
}
