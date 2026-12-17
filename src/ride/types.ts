import type { Gear } from '../scene/motion'

export type Equipment = Exclude<Gear, 'auto'>
export type Mode = 'play' | 'race'
export type Medal = 'gold' | 'silver' | 'bronze' | 'none'
export type Trick = 'grab' | 'spin' | 'flip'
export type Action = Trick | 'auto'
export type Phase = 'ready' | 'running' | 'paused' | 'finished' | 'replay'

export interface RunResult {
  id: string
  at: string
  resort: string
  mode: Mode
  route: string
  routeName?: string
  gear: Equipment
  suit: string
  /** Horizontal route metres, vertical metres, seconds and km/h respectively. */
  distance: number
  drop: number
  duration: number
  maxSpeed: number
  gates: number
  combo: number
  score: number
  medal: Medal
  tricks: number
  falls: number
  lifts: number
  complete: boolean
}

export const suitColours = ['#f46332','#0cbfa9','#1478ec','#ffbd29','#e4447a','#e9f4ff','#253151'] as const
export const suitNames = ['柿橙','冰湖','群青','向日葵','莓红','新雪','靛蓝'] as const
export const validSuit = (v: string | null): v is string => !!v && /^#[a-f0-9]{6}$/i.test(v)
export const gearNames = {board:'单板',skis:'双板'} as const
export const trickNames = {auto:'随势起跳',grab:'抓板',spin:'转体 360°',flip:'后空翻'} as const
export const trickScores = {grab:100,spin:180,flip:260} as const
export const medalNames = {none:'完成挑战',bronze:'铜牌',silver:'银牌',gold:'金牌'} as const
export const modes = {play:'自由滑',race:'旗门挑战'} as const
export const modeOf = (q: URLSearchParams): Mode => q.get('view') === 'race' ? 'race' : 'play'

export interface Steering {
  turn:number
  push:number
  brake:number
  bank?:number
  slide?:number
  tuck?:number
  pipe?:boolean
}
export const neutral: Steering = Object.freeze({turn:0,push:0,brake:0})

export { readLocal as saved, writeLocal as save } from '../account'
export function uniqueId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
}
