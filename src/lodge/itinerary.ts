import { isLift, itemKey, type Item, type Vector } from '../data/resorts'
import { clamp, type Way } from '../scene/field'
import type { Exit, Leg, Network } from './network'

export type LevelLimit = 1 | 2 | 3 | 4
export type Crossing = 'WY' | 'YW'
export interface Request {
  limit: LevelLimit
  start?: string
  at?: number
  through?: Crossing
  end?: string
  until?: number
}
export type Itinerary = ReturnType<typeof describe>
export const maxLegs = 20

export function section(path: Way, start = 0, end = 1) {
  const points: Vector[] = [path.get(start * path.length).toArray()]
  for (let i = 1; i < path.points.length - 1; i++) {
    const t = path.distances[i] / path.length
    if (t > start && t < end) points.push(path.points[i])
  }
  points.push(path.get(end * path.length).toArray())
  return points
}

/** Measure each piece on the clipped, three-dimensional polyline. A walk
 * between a run and a lift is shown as a connector, never a ski segment. */
export function describe(net: Network, legs: Leg[]) {
  let distance = 0, uphill = 0, drop = 0, lifts = 0, difficulty = 0, transfer = 0
  const pieces = legs.map(({key,start,end},i) => {
    const item = net.items.get(key)!, path = net.paths.get(key)!
    const points = section(path,start,end)
    const length = points.slice(1).reduce((sum,p,j) => {
      const q = points[j]
      return sum + Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2])
    },0)
    const change = points[0][1]-points.at(-1)![1]
    const gap = net.exits(key).find(e => e.to === legs[i+1]?.key &&
      Math.abs(e.at-end) < 1e-5 && Math.abs(e.enter-legs[i+1].start) < 1e-5)?.gap ?? 0
    transfer += gap
    if (isLift(item)) {
      lifts++
      uphill += length
    } else {
      distance += length
      drop += Math.max(0,change)
      difficulty = Math.max(difficulty,net.rating(itemKey(item)))
    }
    return {item,key,start,end,points,length,change,gap}
  })
  return {legs,pieces,distance,uphill,drop,lifts,difficulty,transfer,runs:legs.length-lifts}
}

interface Option {
  legs: Leg[]
  metres: number
  vertical: number
  walking: number
  lifts: number
  match: number
  through?: Crossing
  score: number
}
const bridge = (item: Item): item is Item & {id:Crossing} => item.id === 'WY' || item.id === 'YW'
const tail = (p: Option) => p.legs.at(-1)!
// A move must remain forward after the share URL quantizes both endpoints.
const forward = (a:number,b:number) => Math.round(a*1e5)<Math.round(b*1e5)

/** Work backwards from an optional via or finish to keep paths toward it
 * alive when pruning a very large ski area. The forward search below still
 * checks the entry and exit positions, not just adjacency of route names. */
function proximity(net: Network, target?: string) {
  const rank = new Map<string,number>()
  if (!target) return rank
  const incoming = new Map<string,string[]>()
  for (const [key] of net.items) {
    for (const {to} of net.exits(key)) {
      const parents = incoming.get(to) ?? []
      parents.push(key)
      incoming.set(to,parents)
    }
  }
  const queue = [target]
  rank.set(target,0)
  for (let i = 0; i < queue.length; i++) {
    for (const parent of incoming.get(queue[i]) ?? []) {
      if (rank.has(parent)) continue
      rank.set(parent,rank.get(queue[i])!+1)
      queue.push(parent)
    }
  }
  return rank
}

function extend(net: Network, opt: Option, end: number, limit: number): Option {
  const {key,start} = tail(opt)
  const path = net.paths.get(key)!, item = net.items.get(key)!
  const m = (end-start)*path.length
  const dy = path.get(start*path.length).y - path.get(end*path.length).y
  const metres = opt.metres + (isLift(item) ? 0 : m)
  const vertical = opt.vertical + Math.max(0,dy)
  const match = opt.match + (net.rating(itemKey(item)) === limit ? m : 0)
  const through = bridge(item) ? item.id : opt.through
  const lifts = opt.lifts + Number(isLift(item))
  const legs = [...opt.legs.slice(0,-1), {key,start,end}]
  const score = Math.min(5400,metres) + vertical*1.5 + Math.min(1500,match)*.6
    - opt.walking*2 - Math.abs(legs.length-6)*60 - lifts*210 + (through ? 2700 : 0)
  return {...opt,legs,metres,vertical,match,lifts,through,score}
}

/** Build several genuinely different trips, including a no-lift descent when
 * possible. Use a bounded beam and cap duplicate arrival states at busy hubs. */
function search(net: Network, req: Request) {
  const viable = (item: Item) => net.rating(itemKey(item)) <= req.limit &&
    (!req.through || !bridge(item) || item.id === req.through)
  const via = proximity(net,req.through), finish = proximity(net,req.end)
  const priority = (p: Option) => {
    const rank = req.through && !p.through ? via : finish
    return p.score - (rank.size ? (rank.get(tail(p).key) ?? 30)*800 : 0)
  }
  const choices: Option[] = []
  let frontier: Option[] = []
  for (const [key,item] of net.items) {
    if ((req.start ? key !== req.start : isLift(item) || bridge(item)) || !viable(item)) continue
    const start = req.start ? clamp(req.at ?? 0,0,.985) : 0
    const score = Math.min(3000,net.length(key)) + (net.rating(itemKey(item)) === req.limit ? 500 : 0)
    frontier.push({legs:[{key,start,end:1}],metres:0,vertical:0,walking:0,lifts:0,match:0,score})
  }
  for (let depth = 0; frontier.length && depth < 12; depth++) {
    const next: Option[] = [], seen = new Map<string,number>()
    frontier.sort((a,b) => priority(b)-priority(a))
    let count = 0
    for (const p of frontier) {
      const {key,start} = tail(p)
      const state = [key,Math.round(start*200),p.through,p.lifts].join('/')
      const visits = seen.get(state) ?? 0
      if (visits >= 3) continue
      seen.set(state,visits+1)
      if (++count > 96) break
      const finishAt = req.end === key ? req.until ?? 1 : 1
      const done = extend(net,p,finishAt,req.limit)
      if (!isLift(net.items.get(key)!) && (!bridge(net.items.get(key)!) || req.end === key) && (!req.end || req.end === key) &&
          forward(start,finishAt) && (!req.through || req.through === done.through)) choices.push(done)
      if (req.end === key) continue
      for (const e of net.exits(key)) {
        if ((e.at-start)*net.length(key) < Math.min(35,net.length(key)*.32)) continue
        const item = net.items.get(e.to)!
        if (!viable(item) || (isLift(item) && p.lifts >= 1) || (p.through && bridge(item))) continue
        if (p.legs.some(leg => leg.key === e.to)) continue
        const travel = extend(net,p,e.at,req.limit)
        if (isLift(item) && travel.metres < 150 && !req.start) continue
        travel.walking += e.gap
        travel.legs.push({key:e.to,start:e.enter,end:1})
        next.push(travel)
      }
    }
    frontier = next
  }
  choices.sort((a,b) => b.score-a.score)
  const selected: Option[] = []
  const add = (found?: Option) => {
    if (found && !selected.includes(found) && selected.length < 3) selected.push(found)
  }
  add(choices[0])
  if (!req.through && choices[0]?.through)
    add(choices.find(p => p.through && p.through !== choices[0].through))
  add(choices.find(p => p.lifts === 0 && p.legs.length >= 2 && !p.through))
  for (const p of choices) {
    if (selected.length >= 3) break
    const different = selected.every(other => {
      const shared = p.legs.filter(leg => other.legs.some(q => q.key === leg.key)).length
      return shared / Math.max(other.legs.length,p.legs.length) < .71
    })
    if (different) add(p)
  }
  return selected.map(p => describe(net,p.legs))
}

interface Arrival {
  key: string
  start: number
  cost: number
  passed: boolean
  prev?: Arrival
  exit?: Exit
}

/**
 * Fixed destinations need reachability across the whole resort, even when a
 * shorter scenic search would prune the only viable lift chain. Expand one
 * segment per layer. Arrivals at different points on the same piste are not
 * interchangeable: a skier can no longer use a fork already passed. For each
 * directed exit remember the least cost seen at this or any shallower layer,
 * separately before and after the requested pass. All costs are positive.
 */
function connection(net: Network, req: Request) {
  const allowed = (key: string) => net.rating(key) <= req.limit &&
    (!req.through || !bridge(net.items.get(key)!) || key === req.through)
  const costs = [new Map<Exit,number>(),new Map<Exit,number>()]
  let current: Arrival[] = []
  for (const [key,item] of net.items) {
    if ((req.start ? req.start !== key : isLift(item) || bridge(item)) || !allowed(key)) continue
    current.push({key,start:req.start ? clamp(req.at ?? 0,0,.985) : 0,cost:0,passed:!req.through})
  }
  let best: Arrival | undefined, price = Infinity
  for (let depth = 1; current.length && depth <= maxLegs; depth++) {
    const next = [new Map<Exit,Arrival>(),new Map<Exit,Arrival>()]
    for (const n of current) {
      const {key,start,cost} = n
      if (cost >= price) continue
      const item = net.items.get(key)!, distance = net.length(key)
      const passed = n.passed || key === req.through
      const weight = isLift(item) ? 1.4 : 1
      const finishAt = req.end === key ? req.until ?? 1 : 1
      if (passed && forward(start,finishAt) && !isLift(item) && (req.end ? key === req.end : !bridge(item))) {
        const complete = cost + (finishAt-start)*distance
        if (complete < price) { price = complete; best = n }
        if (req.end) continue
      }
      if (depth === maxLegs) continue
      const index = Number(passed)
      for (const exit of net.exits(key)) {
        const travel = (exit.at-start)*distance
        if (travel <= 2 || !allowed(exit.to)) continue
        // Discourage long station walks, repeated transfers and detours.
        const candidate = cost + travel*weight + 4*exit.gap + 70
        if (candidate >= price || candidate >= (costs[index].get(exit) ?? Infinity)) continue
        costs[index].set(exit,candidate)
        next[index].set(exit,{key:exit.to,start:exit.enter,cost:candidate,passed,prev:n,exit})
      }
    }
    current = [...next[0].values(),...next[1].values()]
  }
  if (!best) return
  const legs: Leg[] = []
  let end = req.end ? req.until ?? 1 : 1
  for (let n: Arrival | undefined = best; n; n = n.prev) {
    legs.push({key:n.key,start:n.start,end})
    end = n.exit?.at ?? 1
  }
  return describe(net,legs.reverse())
}

/** On the combined map preserve one option in each direction, even when a
 * large concentration of high-scoring runs prunes the opposite side early. */
export function recommend(net: Network, req: Request) {
  const options = search(net,req)
  if ((req.start && req.end) || (!options.length && (req.through || req.end))) {
    const direct = connection(net,req)
    if (direct) {
      const code = net.encode(direct.legs)
      return [direct,...options.filter(t => net.encode(t.legs) !== code)].slice(0,3)
    }
  }
  if (req.start || req.end || req.through || req.limit < 2 ||
      !net.items.has('WY') || !net.items.has('YW')) return options
  for (const through of ['YW','WY'] as const) {
    if (options.some(t => t.legs.some(l => l.key === through))) continue
    const [alternative] = search(net,{...req,through})
    if (alternative) options.splice(1,0,alternative)
  }
  return options.slice(0,3)
}
