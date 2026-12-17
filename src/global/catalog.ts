import { asset } from '../data/assets'
import { fetchLayer, versioned } from '../loading'

/** Snapshot counts describe line segments, including shared tracks in multi-resort
 * areas. The global and country counts are deduplicated in the source pipeline. */
export interface GlobalArea {
  id:string
  name:string
  local:string
  aliases:string[]
  named:boolean
  country:string
  code:string
  region:string
  city:string
  lat:number
  lon:number
  runs:number
  lifts:number
  km:number
  drop:number
  top:number
  low:number
  longest:number
  /** Easy (including novice), intermediate, advanced and above, unknown. */
  grades:[number,number,number,number]
  lit:number
  dem:boolean
  indoor:boolean
  /** Game-only additions outside the trail survey. */
  simulation?:'tow'|'air'
}

export interface GlobalCatalog {
  v:1
  date:string
  countries:number
  runs:number
  lifts:number
  areas:GlobalArea[]
  /** The combined model reuses the two constituent areas. Do not double-count it. */
  featured:GlobalArea
}

export interface PreviewLine {
  kind:'easy'|'intermediate'|'advanced'|'unknown'|'lift'
  points:[number,number][]
}

let pending:Promise<GlobalCatalog>|undefined

// Supplemental experiences stay outside country totals and the global map.
let scenarios:Promise<GlobalArea[]>|undefined
export function loadScenarios(){
  return scenarios??=fetch(versioned('/lodge/nz.json')).then(async r=>{
    if(!r.ok)throw Error('新西兰模拟场景加载失败')
    const {areas}=await r.json() as {areas:GlobalArea[]}
    if(!areas?.every(a=>/^nz-[a-z-]+$/.test(a.id)&&a.code==='NZ'&&['tow','air'].includes(a.simulation??'')))throw Error('场景目录格式错误')
    return areas
  }).catch(error=>{scenarios=undefined;throw error})
}

export function findArea(catalog:GlobalCatalog,id:string) {
  return id===catalog.featured.id?catalog.featured:catalog.areas.find(entry=>entry.id===id)
}

export function validAreaId(id:string) {
  return /^[a-z0-9][a-z0-9-]{0,47}$/.test(id)
}

export async function fetchBytes(path:string,signal?:AbortSignal) {
  const response=await fetchLayer(typeof document==='undefined'?path:asset(path),signal)
  if(!response.ok)throw Error('雪场资料加载失败 ('+response.status+')')
  return new Uint8Array(await response.arrayBuffer())
}

/** Files carry their own gzip wrapper. This works when object storage does not
 * set Content-Encoding, or when an intermediary has already removed it. */
export async function unpack<T>(bytes:Uint8Array<ArrayBuffer>):Promise<T>{
  if(bytes[0]!==31||bytes[1]!==139)return JSON.parse(new TextDecoder().decode(bytes))
  if(typeof DecompressionStream!=='undefined'){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).json()
  }
  const {gunzipSync}=await import('three/addons/libs/fflate.module.js')
  return JSON.parse(new TextDecoder().decode(gunzipSync(bytes)))
}

export function loadCatalog():Promise<GlobalCatalog>{
  return pending??=fetchBytes('/global/catalog.bin')
    .then(unpack<GlobalCatalog>)
    .then(data=>{
      if(data.v!==1||!data.areas?.length||!data.featured)throw Error('雪场目录格式错误')
      return data
    }).catch(error=>{pending=undefined;throw error})
}

/** North up, viewBox="0 0 320 180". One simplified overview per area, with no
 * terrain, scene or Three imports. Geometry for riding always uses the site file. */
export function decodePreview(bytes:Uint8Array):PreviewLine[]{
  const kinds=['easy','intermediate','advanced','unknown','lift'] as const
  const lines:PreviewLine[]=[]
  if(bytes[0]!==1)throw Error('线路预览格式错误')
  for(let i=1;i<bytes.length;){
    const token=bytes[i++], kind=kinds[token>>5], count=token&31
    if(!kind||count<2||i+count*2>bytes.length)throw Error('线路预览不完整')
    const points:PreviewLine['points']=[]
    for(let j=0;j<count;j++)points.push([bytes[i++]*1.25,bytes[i++]*.75])
    lines.push({kind,points})
  }
  return lines
}

export async function previewLines(id:string,signal?:AbortSignal){
  if(!validAreaId(id))throw Error('无效的雪场编号')
  return decodePreview(await fetchBytes(id.startsWith('nz-')?'/resorts/'+id+'/trace.bin':'/global/traces/'+id+'.bin',signal))
}
