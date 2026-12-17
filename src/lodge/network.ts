import { isLift, itemKey, itemLevel, publicItems, type Atlas, type Item } from '../data/resorts'
import { getGlobal } from '../global/site'
import { junctions } from './junctions'
import { Way } from '../scene/field'
import { pathOf } from '../scene/plan'

/** Progress uses the same clocks as the simulation: horizontal for skis,
 * uphill 3-D arclength for lifts. Positive turn means right in local travel. */
export interface Exit {
  from: string
  to: string
  at: number
  enter: number
  turn: number
  gap: number
  kind: 'lift' | 'fork' | 'cross' | 'link'
}
export interface Leg {
  key: string
  start: number
  end: number
}

export const grade = (item: Item) => ({easy:1,intermediate:2,advanced:3,park:4,lift:0})[itemLevel(item)]

export class Network {
  readonly items = new Map<string, Item>()
  readonly paths = new Map<string, Way>()
  private readonly ratings = new Map<string,number>()
  private readonly junctions: Map<string, Exit[]>

  constructor(atlas: Atlas) {
    const site = getGlobal(atlas)
    for (const item of publicItems(atlas)) {
      const key = itemKey(item)
      const path = new Way(pathOf(item), isLift(item))
      if (path.points.length < 2 || path.length < 1) continue
      const type = !isLift(item) ? site?.runs.get(item.id)?.kind : undefined
      const rating = type === 'unknown' ? 5 :
        type === 'expert' || type === 'extreme' || type === 'freeride' ? 4 : grade(item)
      this.ratings.set(key,rating)
      this.items.set(key, item)
      this.paths.set(key, path)
    }
    this.junctions = junctions(this,site?.area.id)
  }
  rating(key: string) { return this.ratings.get(key) ?? 5 }
  length(key: string) { return this.paths.get(key)?.length ?? 0 }
  exits(key: string): Exit[] { return this.junctions.get(key) ?? [] }
  next(key: string): Exit | undefined {
    const base = this.items.get(key)
    if (!base) return
    const limit = this.rating(key) || 2
    const score = (e: Exit) => {
      const d = this.rating(e.to)
      const tier = !d ? 2 : d <= limit ? 0 : d
      return tier * 1000 + e.gap + Math.abs(e.turn)*16 + (1-e.at)*this.length(key)
    }
    return this.exits(key).filter(e => (1-e.at)*this.length(key) <= 45)
      .sort((a,b) => score(a)-score(b))[0]
  }

  encode(legs: Leg[]) {
    return legs.map(l => [encodeURIComponent(l.key).replaceAll('~','%7E'), Math.round(l.start * 1e5), Math.round(l.end * 1e5)].join('~')).join(',')
  }
  decode(source: string): Leg[] {
    if (!source || source.length > 4096) return []
    const legs: Leg[] = []
    for (const part of source.split(',')) {
      if (legs.length >= 32 || !/^[^~]+~\d{1,6}~\d{1,6}$/.test(part)) return []
      const [id,a,b] = part.split('~')
      let key: string
      try { key = decodeURIComponent(id) } catch { return [] }
      const start = Number(a) / 1e5, end = Number(b) / 1e5
      if (!this.items.has(key) || !(start >= 0 && start < end && end <= 1)) return []
      const prev = legs.at(-1)
      if (prev) {
        const edge = this.exits(prev.key).find(e => e.to === key &&
          Math.abs(prev.end-e.at) < .000006 && Math.abs(start-e.enter) < .000006)
        if (!edge) return []
        // Restore exact exits to keep the game clock and branch selection in sync.
        prev.end = edge.at
        legs.push({key,start:edge.enter,end})
      } else legs.push({key,start,end})
    }
    return legs
  }
}
const byAtlas = new WeakMap<Atlas, Network>()
export function createNetwork(atlas: Atlas) {
  let network = byAtlas.get(atlas)
  if (!network) byAtlas.set(atlas, network = new Network(atlas))
  return network
}
