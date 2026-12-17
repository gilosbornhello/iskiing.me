import { Box3, Vector3 } from 'three'
import type { Vector } from '../data/resorts'
import type { CameraRig } from '../scene/camera'
import type { Mountain } from '../scene/world'
import { Ambience } from '../scene/ambience'
import { clamp } from '../scene/field'
import { MapLayer } from './map'
import { linePins, endPins, planPins, placePins, type Marker } from './pins'
import { km, type Directory, type Line } from './domain'
import type { Listing } from './list'
import type { Planner } from './planner'
import type { Place } from './places'

export interface Selection {
  line?: Line
  place?: Place
  detail: boolean
  at: number
}
export class Stage {
  private readonly host: HTMLElement
  private readonly world: Mountain
  private readonly rig: CameraRig
  private readonly dir: Directory
  private readonly panel: HTMLElement
  private readonly banner: HTMLElement
  private readonly north: SVGElement
  private readonly scale: HTMLElement
  private lastScale = -1
  private lastHeading = -1000
  private readonly background: Ambience
  readonly map: MapLayer
  labels = true
  color = true
  private readonly overview: Vector3[]
  constructor(host: HTMLElement,world: Mountain,rig: CameraRig,dir: Directory) {
    this.host = host
    this.world = world
    this.rig = rig
    this.dir = dir
    this.panel = host.querySelector('.lod-panel')!
    this.banner = host.querySelector('.lod-selection')!
    this.scale = host.querySelector('.lod-scale')!
    this.north = host.querySelector('.lod-north svg')!
    this.background = new Ambience(world.scene,world.atlas)
    this.map = new MapLayer(host.querySelector('.lod-overlay')!,dir,rig)
    this.overview = Array.from(dir.lines.values()).flatMap(({path}) => {
      const step = Math.max(1,Math.ceil(path.points.length/20))
      return path.points.filter((_,i) => i%step === 0 || i === path.points.length-1).map(p => new Vector3(...p))
    })
    rig.panelArea = () => this.panel.getBoundingClientRect()
  }

  atmosphere(snow: boolean) {
    document.body.dataset.time = this.world.day
    this.background.snow = snow
  }

  private rect(detail = false) {
    const w = innerWidth, h = innerHeight, sheet = this.rig.sheet
    const panel = this.panel.getBoundingClientRect(), banner = this.banner.getBoundingClientRect()
    const head = this.host.querySelector('.lod-top')!.getBoundingClientRect().bottom
    const rail = this.host.querySelector('.lod-stack')!.getBoundingClientRect()
    const credit = this.host.querySelector('.lod-foot')!.getBoundingClientRect()
    const top = head + (detail ? (sheet || this.rig.short ? 33 : 42) : 9)
    const left = (sheet ? 0 : panel.right)+10
    const right = (rail.width ? rail.left : w) - (detail ? 14 : 5)
    const bottom = Math.max(top+70,Math.min(
      sheet && panel.height > 0 ? (panel.top < top+100 ? h*.57 : panel.top-8) : h-(this.rig.short ? 38 : 58),
      sheet && credit.height > 0 ? credit.top-5 : h,
      banner.height > 0 ? banner.top-10 : h))
    return {left,right,top,bottom,width:right-left,height:bottom-top}
  }

  /** Frame the actual set of surveyed vertices in the part of the viewport
   * that remains visible. In particular the drawer and start card can both
   * move during a selection, and a range spanning two resorts is not square. */
  private fit(points: Vector3[], detail: boolean) {
    if (!points.length) return
    const r = this.rect(detail), rig = this.rig, goal = rig.goal
    const w = innerWidth, h = innerHeight
    goal.cx = (r.left+r.right)/(2*w)
    goal.cy = (r.top+r.bottom)/(2*h)
    const twin = this.dir.id === 'chongli'
    // In portrait full-screen the valley's long axis would run across the
    // short side of the screen. Looking along it makes both resorts readable.
    const tall = twin && !detail && rig.sheet && r.height > r.width*1.43
    goal.tilt = detail ? .85 : tall ? .78 : twin ? rig.sheet ? .54 : .48 : rig.sheet ? .61 : .55
    goal.fov = rig.sheet ? 44 : 35
    const direction = this.dir.resort.heading + (tall ? 1.54 : twin && !detail ? .68 : 0)
    goal.yaw = direction
    new Box3().setFromPoints(points).getCenter(goal.target)
    const tan = Math.tan(goal.fov*Math.PI/360)
    const sx = Math.sin(direction), cx = Math.cos(direction)
    const sy = Math.sin(goal.tilt), cy = Math.cos(goal.tilt)
    const width = clamp(r.width/w,.17,.98)*(detail ? .81 : tall ? .994 : twin ? 1.09 : 1.02)
    const height = clamp(r.height/h,.1,.92)*(detail ? .83 : .95)
    let radius = 0
    for (const p of points) {
      const dx = p.x-goal.target.x, dy = p.y-goal.target.y, dz = p.z-goal.target.z
      const x = dx*cx-dz*sx
      const y = dy*cy-(dx*sx+dz*cx)*sy
      const z = dy*sy+(dx*sx+dz*cx)*cy
      radius = Math.max(radius,z+Math.abs(x)/(tan*w/h*width),z+Math.abs(y)/(tan*height))
    }
    goal.radius = Math.max(radius,detail ? 215 : 330)
  }

  frame(selection: Selection,plan: Planner,step = -1) {
    const {line,place} = selection
    const trip = plan.active && !plan.target ? plan.trip : undefined
    if (trip) {
      this.rig.index()
      const legs = step >= 0 && trip.pieces[step] ? [trip.pieces[step]] : trip.pieces
      this.fit(legs.flatMap(p => p.points.map(v => new Vector3(...v))),true)
    } else if (place?.roof && !plan.active) {
      const {center,width,heading} = place.roof
      const box = this.rect(true)
      const aspect = Math.max(.22,Math.min(box.width,box.height)/innerHeight)
      this.focus(center,Math.max(85,width*1.92/aspect))
      this.rig.goal.yaw = heading
      this.rig.goal.tilt = .46
    } else if (place?.position && !plan.active) {
      this.focus(place.position,365)
    } else if (line && !plan.active) {
      this.rig.detail(line.item)
      this.fit(line.path.points.map(v => new Vector3(...v)),true)
    } else {
      this.rig.index()
      this.fit(this.overview,false)
    }
  }

  focus(position: Vector, radius = 200) {
    const r = this.rect(true)
    this.rig.focus(position,radius,this.dir.resort.heading)
    const goal = this.rig.goal
    goal.cx = (r.left+r.right)/(2*innerWidth)
    goal.cy = (r.top+r.bottom)/(2*innerHeight)
    goal.tilt = .72
  }

  marks(list: Listing,selection: Selection,plan: Planner) {
    const {line,place,at} = selection, dir = this.dir
    let markers: Marker[] = []
    let filter: Set<string> | undefined
    if (plan.active) {
      if (plan.target) {
        const candidates = plan.candidates
        filter = new Set(candidates.map(l => l.key))
        markers = linePins(candidates,dir)
      } else if (plan.trip) markers = planPins(plan.trip,dir)
      else markers = linePins(dir.runs,dir)
    } else if (place) {
      markers = placePins([place])
    } else if (line) {
      markers = endPins(line,at)
    } else if (list.tab === 'places') {
      markers = placePins(list.points)
    } else {
      const all = list.tab === 'guide' || (list.tab === 'runs' && list.level === 'all' && !list.query && list.sort !== 'saved')
      const bridges = dir.id === 'chongli' ? [dir.lines.get('WY')!,dir.lines.get('YW')!].filter(Boolean) : []
      const other = all ? [...dir.runs,...dir.lifts] : list.lines
      if (!all) filter = new Set(other.map(l => l.key))
      const sorted = all ? [...bridges, ...dir.runs.slice(0,2),...dir.lifts.slice(0,4),...other]
        : other
      markers = linePins([...new Set(sorted)],dir)
    }
    this.map.set({markers:this.labels || line || place || plan.target ? markers : [],
      show:!!plan.target || this.color && (plan.active || list.tab !== 'places'),
      picked:plan.active ? undefined : line,trip:plan.active && !plan.target ? plan.trip : undefined,filter})
  }

  update(sim: number) {
    this.background.update(sim,this.rig.camera,this.rig.current.radius,this.world.night.value)
    this.map.update()
    const degrees = (90+this.rig.current.yaw*180/Math.PI)%360
    if (Math.abs(degrees-this.lastHeading) > .1) {
      this.north.style.transform = 'rotate('+degrees.toFixed(1)+'deg)'
      this.lastHeading = degrees
    }
    const unit = this.rig.metersPerPixel
    if (unit > 0 && Math.abs(unit-this.lastScale)/unit > .016) {
      this.lastScale = unit
      const pow = 10**Math.floor(Math.log10(unit*83))
      const value = (unit*83/pow >= 5 ? 5 : unit*83/pow >= 2 ? 2 : 1)*pow
      this.scale.style.width = Math.max(36,value/unit)+'px'
      this.scale.textContent = value < 1 ? Math.round(value*100)+' cm' : km(value,1)
    }
  }
}
