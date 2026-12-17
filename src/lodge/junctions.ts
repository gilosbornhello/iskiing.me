import { isLift, itemLevel, type Item, type Vector } from '../data/resorts'
import { clamp, mix, type Way } from '../scene/field'
import type { Exit, Network } from './network'

interface Track {
  key: string
  path: Way
  item: Item
  bridge: boolean
}
interface Segment {
  track: Track
  index: number
  p: Vector
  q: Vector
  dx: number
  dz: number
}
interface Near { track: Track, t: number, gap: number, y: number }

const cell = 48
const bucket = (x: number, z: number) => x * 1048576 + z
const plane = (a: Vector, b: Vector) => Math.hypot(a[0] - b[0], a[2] - b[2])
function along({track, index}: Segment, v: number) {
  const {distances, length} = track.path
  return mix(distances[index-1], distances[index], v) / length
}

/** Intersect the centrelines in plan and reject overpasses using the two
 * interpolated heights. Do not join tracks just because they run in parallel. */
function crossing(a: Segment, b: Segment) {
  const det = a.dx * b.dz - a.dz * b.dx
  if (Math.abs(det) < 1e-6) return
  const x = b.p[0]-a.p[0], z = b.p[2]-a.p[2]
  const s = (x * b.dz - z * b.dx) / det, t = (x * a.dz - z * a.dx) / det
  if (Math.min(s,t) < 0 || Math.max(s,t) > 1) return
  const y = mix(a.p[1],a.q[1],s)-mix(b.p[1],b.q[1],t)
  if (Math.abs(y) > 4) return
  return [along(a,s), along(b,t)]
}

/** Spatial index in metres. Only non-lift segments are indexed. A cable
 * crossing a piste must never be an invitation to board in mid-air. */
class Tracks {
  private readonly cells = new Map<number, Segment[]>()

  add(track: Track, found: (other: Track, a: number, b: number) => void) {
    const {points} = track.path
    for (let i = 1; i < points.length; i++) {
      const p = points[i-1], q = points[i], dx = q[0]-p[0], dz = q[2]-p[2]
      if (Math.abs(dx) + Math.abs(dz) < 1e-5) continue
      const segment = {p, q, track, index: i, dx, dz}
      const seen = new Set<Segment>()
      for (let u = Math.floor(Math.min(p[0],q[0])/cell); u <= Math.floor(Math.max(p[0],q[0])/cell); u++) {
        for (let v = Math.floor(Math.min(p[2],q[2])/cell); v <= Math.floor(Math.max(p[2],q[2])/cell); v++) {
          const id = bucket(u,v)
          let bin = this.cells.get(id)
          if (!bin) this.cells.set(id, bin = [])
          for (const other of bin) {
            if (track === other.track || seen.has(other)) continue
            seen.add(other)
            const hit = crossing(segment,other)
            if (hit) found(other.track,hit[0],hit[1])
          }
          bin.push(segment)
        }
      }
    }
  }

  /** Project a start/finish or a lift station onto nearby pistes. The closest
   * vertex alone would miss junctions on sparsely surveyed polylines. */
  near(point: Vector, radius: number) {
    const best = new Map<Track, Near>()
    for (let u = Math.floor((point[0]-radius)/cell); u <= Math.floor((point[0]+radius)/cell); u++) {
      for (let v = Math.floor((point[2]-radius)/cell); v <= Math.floor((point[2]+radius)/cell); v++) {
        for (const s of this.cells.get(bucket(u,v)) ?? []) {
          const {track, p, q, dx, dz} = s
          const x = point[0]-p[0], z = point[2]-p[2]
          const f = clamp((x*dx+z*dz)/(dx*dx+dz*dz))
          const gap = Math.hypot(x-dx*f,z-dz*f)
          if (gap > radius || gap >= (best.get(track)?.gap ?? Infinity)) continue
          best.set(track, {track,t:along(s,f),gap,y:mix(p[1],q[1],f)})
        }
      }
    }
    return best.values()
  }
}

function turn(a: Way, at: number, b: Way, enter: number) {
  const x = at*a.length, y = enter*b.length
  const near = a.get(x), into = b.get(y)
  const heading = near.sub(a.get(x-22))
  const exit = b.get(y+22).sub(into)
  const angle = Math.atan2(exit.z,exit.x) - Math.atan2(heading.z,heading.x)
  return Math.atan2(Math.sin(angle),Math.cos(angle))
}

export function junctions(network: Network, area?: string) {
  const result = new Map<string, Exit[]>()
  const index = new Tracks()
  const tracks: Track[] = []
  const dual = network.items.has('WY') && network.items.has('YW')
  const add = (a: Track, b: Track, at: number, enter: number, gap = 0) => {
    if (a === b || at*a.path.length < Math.min(22, a.path.length*.35)) return
    if ((1-enter)*b.path.length < Math.min(28,b.path.length*.47)) return
    const boarding = isLift(b.item), exiting = isLift(a.item)
    const cross = dual && 'area' in a.item && 'area' in b.item && a.item.area !== b.item.area
    if (cross && !(a.bridge && at > .94)) return
    if (a.bridge && at < .94 || b.bridge && enter > .05) return
    if (!boarding && !exiting && at < .999 && !b.bridge && !a.bridge) {
      // Shared tails such as 1A/2A are one piste, not a fork every sample.
      const left = Math.min(a.path.length*(1-at),b.path.length*(1-enter),48)
      const upcoming = a.path.get(a.path.length*at + left)
      if (upcoming.distanceTo(b.path.get(b.path.length*enter+left)) < 4) return
    }
    // Keep the specialised competition models self-contained except for
    // their start/finish. Aerial jumps and half-pipes are not through routes.
    if ((!exiting && itemLevel(a.item) === 'park' && at < .97) ||
        (!boarding && itemLevel(b.item) === 'park' && enter > .03)) return
    let options = result.get(a.key)
    if (!options) result.set(a.key,options = [])
    const nearby = options.findIndex(e => e.to === b.key &&
      Math.abs(e.at-at)*a.path.length < 66 && Math.abs(e.enter-enter)*b.path.length < 66)
    if (nearby >= 0 && options[nearby].gap <= gap) return
    const angle = turn(a.path,at,b.path,enter)
    if (!boarding && !exiting && at < .96 && Math.abs(angle) > 2.42) return
    const kind = boarding ? 'lift' : (cross || b.bridge) ? 'cross' : (exiting || at >= .98) ? 'link' : 'fork'
    const option = {from:a.key,to:b.key,at,enter,turn:angle,gap,kind} satisfies Exit
    if (nearby >= 0) options[nearby] = option
    else options.push(option)
  }
  for (const [key,item] of network.items) {
    const bridge = dual && (key === 'WY' || key === 'YW')
    const track = {key,item,path:network.paths.get(key)!,bridge}
    tracks.push(track)
    if (!isLift(item)) index.add(track,(other,x,y) => {
      add(track,other,x,y)
      add(other,track,y,x)
    })
  }
  for (const track of tracks) {
    const start = track.path.points[0], end = track.path.points.at(-1)!
    if (isLift(track.item)) {
      // The station path follows the rope above the snow. A short terminal
      // walk is allowed at grade, but is never counted as downhill distance.
      for (const {track:from, t, gap, y} of index.near(start,145)) {
        const finish = from.path.points.at(-1)!
        const atEnd = (1-t)*from.path.length < 175 && plane(start,finish) <= 145
        if ((!atEnd && gap > 24) || Math.abs(start[1]-(atEnd ? finish[1] : y)) > 22) continue
        add(from,track,atEnd ? 1 : t,0,atEnd ? plane(start,finish) : gap)
      }
      for (const {track:to,t,gap,y} of index.near(end,145)) {
        const first = to.path.points[0]
        const atStart = t*to.path.length < 95 && plane(end,first) <= 145
        if ((!atStart && gap > 26) || Math.abs(end[1]-(atStart ? first[1] : y)) > 21) continue
        add(track,to,1,atStart ? 0 : t,atStart ? plane(end,first) : gap)
      }
      // The Olympus line is a chain of three rope tows. Only link the two
      // terminal pairs shown by the snapshot, never crossing haul ropes.
      if (area==='w976135206' && (track.key==='L1' || track.key==='L2')) {
        const next=tracks.find(t=>t.key===(track.key==='L1'?'L2':'L3'))
        if (next) {
          const base=next.path.points[0], gap=plane(end,base)
          if (gap<42 && Math.abs(end[1]-base[1])<12) add(track,next,1,0,gap)
        }
      }
      // The surveyed Temple Tow ends just above the two starts. This short
      // downward transfer is a cut, not a newly drawn or scored ski run.
      if (area==='r11082907' && track.key==='L1') {
        for (const to of tracks.filter(t=>t.key==='R05'||t.key==='R06')) {
          const first=to.path.points[0], gap=plane(end,first)
          if (gap<45 && end[1]>=first[1] && end[1]-first[1]<39) add(track,to,1,0,gap)
        }
      }
      // The upper stations on either side of Jinhua Pavilion share a broad
      // ridge (see the Genting guide). Model a station walk, not an invented
      // piste. Bound this exception to the surveyed terminals and trailheads.
      if (area === 'chongli' || area === 'genting') {
        const other = track.key === 'LY1' ? ['1E','6A','6C'] : track.key === 'LY6' ? ['1A','1C'] : []
        for (const key of other) {
          const to = tracks.find(t => t.key === key)
          if (!to) continue
          const first = to.path.points[0], gap = plane(end,first)
          if (gap <= 200 && Math.abs(first[1]-end[1]) <= 12) add(track,to,1,0,gap)
        }
      }
    } else {
      for (const {track:to,t,gap,y} of index.near(end,29)) {
        if (Math.abs(y-end[1]) > (t < .02 ? 9 : 6) || y-end[1] > 3.8) continue
        add(track,to,1,t,gap)
      }
      for (const {track:from,t,gap,y} of index.near(start,23)) {
        if (Math.abs(y-start[1]) > 5 || start[1]-y > 3.8) continue
        add(from,track,t,0,gap)
      }
    }
  }
  for (const options of result.values()) options.sort((a,b) => a.at-b.at || a.turn-b.turn)
  return result
}
