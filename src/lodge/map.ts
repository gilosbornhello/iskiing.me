import { Matrix4, Vector3 } from 'three'
import type { CameraRig } from '../scene/camera'
import { clamp, mix } from '../scene/field'
import type { Vector } from '../data/resorts'
import type { Directory, Line } from './domain'
import type { Itinerary } from './itinerary'
import { Pins, type Marker } from './pins'

interface Vertex { x: number, y: number, t: number, visible: boolean }
interface Drawing {
  vertices: Vertex[]
  path: Path2D
}
interface Trace extends Drawing {line: Line}
export const colors = {
  easy:'#008956', intermediate:'#146ad7', advanced:'#132e4c', expert:'#ae2350',
  park:'#cc4913', lift:'#8b438c', unknown:'#647581',
}
const point = new Vector3()

/** Draw a cartographic overlay in CSS pixels. The projection, pointer hit
 * testing and text pins all use the same camera matrix and route clock. A
 * static view reuses its paths, even as the simulation continues underneath. */
export class MapLayer {
  private readonly canvas = document.createElement('canvas')
  private readonly pen: CanvasRenderingContext2D
  private readonly rig: CameraRig
  private readonly dir: Directory
  private readonly view = new Matrix4()
  private traces: Trace[] = []
  private stamp = ''
  private dirty = true
  private width = 0
  private height = 0
  private readonly pins: Pins
  private lastHover = ''
  private selected?: Line
  private origin?: Vector
  private trip?: Itinerary
  private show = true
  private filter?: Set<string>

  constructor(host: HTMLElement, dir: Directory, rig: CameraRig) {
    this.dir = dir
    this.rig = rig
    this.canvas.className = 'lod-canvas'
    this.canvas.setAttribute('aria-hidden','true')
    this.pen = this.canvas.getContext('2d')!
    host.append(this.canvas)
    this.pins = new Pins(host,rig)
  }

  set(options: {markers: Marker[], show: boolean, picked?: Line, trip?: Itinerary, filter?: Set<string>}) {
    this.filter = options.filter
    this.show = options.show
    this.selected = options.picked
    this.origin = options.markers.find(m => m.cls === 'start')?.position[0]
    this.trip = options.trip
    this.pins.set(options.markers)
    this.dirty = true
    this.lastHover = ''
  }

  hover(key: string) {
    if (this.lastHover === key) return
    this.lastHover = key
    this.dirty = true
  }

  private project(points: Vector[], line?: Line): Drawing {
    const vertices: Vertex[] = [], path = new Path2D()
    const far = this.rig.metersPerPixel
    // Discard sub-pixel samples for drawing only. Keep endpoints and absolute
    // travel progress so tapping a simplified path still lands on the route.
    const ds = line?.path.distances
    const length = line?.path.length ?? 1
    let previous: Vertex | undefined, last = -Infinity, blocked = false, check = -Infinity
    for (let i = 0; i < points.length; i++) {
      const v = points[i], d = ds?.[i] ?? i
      if (line && d-last < far*1.9 && i !== points.length-1) continue
      last = d
      point.fromArray(v).applyMatrix4(this.view)
      const x = (point.x + 1)*this.width/2, y = (1-point.y)*this.height/2
      if ((this.rig.current.tilt < .45 || this.rig.current.radius < 850) &&
          d-check > (line ? Math.max(12,far*14) : 3)) {
        blocked = this.rig.isOccluded(v)
        check = d
      }
      const visible = !blocked && point.z >= -1 && point.z <= 1
      const p = {x,y,t:d/length,visible}
      if (visible) {
        if (previous?.visible) path.lineTo(x,y)
        else path.moveTo(x,y)
      }
      previous = p
      vertices.push(p)
    }
    return {vertices,path}
  }

  private dot(at: Vector,color: string) {
    point.fromArray(at).applyMatrix4(this.view)
    if (point.z < -1 || point.z > 1 || this.rig.isOccluded(at)) return
    const pen = this.pen
    pen.setLineDash([])
    pen.globalAlpha = 1
    pen.beginPath()
    pen.arc((point.x+1)*this.width/2,(1-point.y)*this.height/2,this.rig.small ? 4.3 : 5,0,Math.PI*2)
    pen.fillStyle = color
    pen.fill()
    pen.strokeStyle = '#fff'
    pen.lineWidth = 2.2
    pen.stroke()
  }

  private stroke(path: Path2D, line: Line, focus: boolean, alpha: number) {
    const pen = this.pen
    const rope = line.level === 'lift'
    const small = this.rig.small || this.rig.short
    const size = focus ? (small ? 4.1 : 5) : (small ? 1.9 : 2.45) * (rope ? .82 : 1)
    pen.setLineDash(rope ? [6,4] : [])
    pen.globalAlpha = alpha*.92
    pen.strokeStyle = '#ffffff'
    pen.lineWidth = size + (focus ? 3 : 1.55)
    pen.stroke(path)
    pen.globalAlpha = alpha
    pen.strokeStyle = colors[line.difficulty]
    pen.lineWidth = size
    pen.stroke(path)
  }

  private draw() {
    const pen = this.pen
    pen.clearRect(0,0,this.width,this.height)
    pen.lineJoin = pen.lineCap = 'round'
    const focus = this.selected || this.lastHover || this.trip
    if (this.show) {
      const alpha = focus ? .24 : this.dir.lines.size > 260 ? .48 : .76
      for (const {path,line} of this.traces) {
        if (this.filter && !this.filter.has(line.key)) continue
        this.stroke(path,line,false,alpha)
      }
    }
    for (const {path,line} of this.traces) {
      if (line === this.selected || line.key === this.lastHover) this.stroke(path,line,true,1)
    }
    if (this.trip) {
      for (const {points,key} of this.trip.pieces)
        this.stroke(this.project(points).path,this.dir.lines.get(key)!,true,1)
      this.dot(this.trip.pieces.at(-1)!.points.at(-1)!,'#b53e16')
      this.dot(this.trip.pieces[0].points[0],'#006566')
    } else if (this.selected && this.origin) {
      this.dot(this.selected.path.points.at(-1)!,'#b53e16')
      this.dot(this.origin,'#006566')
    }
    pen.globalAlpha = 1
    this.dirty = false
  }

  hit(x: number,y: number,pad: number,only?: Line) {
    let best = pad*pad, match: {line: Line, t: number} | undefined
    for (const {line,vertices} of this.traces) {
      if (only && line !== only) continue
      if (!only && this.filter && !this.filter.has(line.key) && this.selected !== line) continue
      for (let i = 1; i < vertices.length; i++) {
        const a = vertices[i-1], b = vertices[i]
        if (!a.visible || !b.visible || x < Math.min(a.x,b.x)-pad || x > Math.max(a.x,b.x)+pad ||
            y < Math.min(a.y,b.y)-pad || y > Math.max(a.y,b.y)+pad) continue
        const dx = b.x-a.x, dy = b.y-a.y
        const k = clamp(((x-a.x)*dx+(y-a.y)*dy)/Math.max(.001,dx*dx+dy*dy))
        const error = (a.x+dx*k-x)**2 + (a.y+dy*k-y)**2
        if (error < best) {
          best = error
          match = {line,t:mix(a.t,b.t,k)}
        }
      }
    }
    return match && !this.rig.isOccluded(match.line.point(match.t)) ? match : undefined
  }

  update() {
    const camera = this.rig.camera
    this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const stamp = [innerWidth,innerHeight,...this.view.elements.map(n => n.toFixed(6))].join('/')
    if (this.stamp !== stamp) {
      this.stamp = stamp
      if (this.width !== innerWidth || this.height !== innerHeight) {
        this.width = innerWidth
        this.height = innerHeight
        const dpr = Math.min(devicePixelRatio,2,Math.sqrt(4900000/(this.width*this.height)))
        this.canvas.width = Math.round(this.width*dpr)
        this.canvas.height = Math.round(this.height*dpr)
        this.pen.setTransform(dpr,0,0,dpr,0,0)
      }
      this.traces = Array.from(this.dir.lines.values(),line => ({line,...this.project(line.path.points,line)}))
      this.dirty = true
    }
    if (this.dirty) {
      this.draw()
      this.pins.update()
    }
  }
}
