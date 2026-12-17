import type { Atlas, Vector } from '../data/resorts'
import type { GlobalArea } from './catalog'

interface LineInfo {
  /** Physical resort. On the combined board this is wanlong or genting. */
  area:string
  kind:string
  lit:boolean|null
  /** Ground-projected arc length in metres. */
  ground:number
  /** Source identities, e.g. w123 for a way and r456 for a relation. */
  refs:string[]
}

export interface RunInfo extends LineInfo {
  kind:'novice'|'easy'|'intermediate'|'advanced'|'expert'|'extreme'|'freeride'|'unknown'
}

export interface LiftInfo extends LineInfo {
  seats:number|null
  duration:number|null
}

export interface GlobalSite {
  area:GlobalArea
  /** North, altitude above atlas.datum, east. */
  xy(lon:number,lat:number):Vector
  /** Longitude and latitude in WGS84. */
  geo(x:number,z:number):[number,number]
  runs:Map<string,RunInfo>
  lifts:Map<string,LiftInfo>
}

const sites = new WeakMap<Atlas,GlobalSite>()

/** Maps are keyed by item.id (without the UI's L prefix). */
export function getGlobal(atlas:Atlas){return sites.get(atlas)}

export function registerSite(atlas:Atlas,site:GlobalSite){sites.set(atlas,site)}
