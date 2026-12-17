import { fetchBytes, unpack } from './catalog'

export type StopKind='airport'|'rail'|'highspeed'
export interface TransportStop {
  /** Local transport key, stable across language and scope switches. */
  id:string
  kind:StopKind
  name:string
  local:string
  /** ISO 3166-1 alpha-2 country or territory. */
  code:string
  region:string
  lat:number
  lon:number
  iata?:string
  aliases:string[]
  /** Link to the underlying public record. */
  source:string
}

export interface DriveLeg {
  km:number
  /** Model estimate from road class and signed speed limits, without traffic. */
  minutes:number
  /** Simplified WGS84 [longitude, latitude] path, in order of travel. */
  points:[number,number][]
}

export interface DrivePair {
  /** Station or airport to the resort entrance. */
  to:DriveLeg
  /** Resort entrance to the station or airport. */
  from:DriveLeg
  /** Name of the road access point used for both journeys. */
  destination:string
  origin:string
  source:string
  date:string
}

type StopRecord=[string,number,string,string,string,string,number,number,string,string[],string]
interface StopFile {v:1,scope:string,rows:StopRecord[]}
interface RouteFile {v:1,pairs:Record<string,DrivePair>}
const kinds:StopKind[]=['airport','rail','highspeed']
const buffers=new Map<string,Promise<TransportStop[]>>()
let routes:Promise<RouteFile>|undefined

function recordUrl(token:string){
  const id=encodeURIComponent(token.slice(1))
  if(token.startsWith('a'))return 'https://ourairports.com/airports/'+id+'/'
  if(token.startsWith('g'))return 'https://www.geonames.org/'+id+'/'
  const feature=token.startsWith('n')?'node':token.startsWith('w')?'way':'relation'
  return 'https://www.openstreetmap.org/'+feature+'/'+id
}

export function decodeStops(data:StopFile,scope:string){
  if(data?.v!==1||data.scope!==scope||!Array.isArray(data.rows))throw Error('交通数据版本错误')
  return data.rows.map((row):TransportStop=>{
    if(!Array.isArray(row)||row.length!==11)throw Error('交通站点数据不完整')
    const [id,k,name,local,code,region,y,x,iata,aliases,token]=row
    if(!Number.isInteger(x)||!Number.isInteger(y)||Math.abs(x)>180e6||Math.abs(y)>90e6)throw Error('交通站点坐标无效')
    if(!Number.isInteger(k)||!kinds[k]||!name||typeof name!=='string'||typeof local!=='string'||
      typeof region!=='string'||!Array.isArray(aliases)||!aliases.every(s=>typeof s==='string')||
      typeof id!=='string'||!/^[a-z0-9-]{1,48}$/.test(id)||!/^[A-Z]{2}$/.test(code)||
      (scope!=='*'&&code!==scope)||typeof token!=='string'||
      (k===0?!/^a[A-Z0-9-]+$/.test(token)||!/^[A-Z]{3}$/.test(iata):!/^([ng]\d+)$/.test(token)||iata!=='')){
      throw Error('交通站点资料无效')
    }
    return {id,kind:kinds[k],name,local:local||name,code,region,lat:y/1e6,lon:x/1e6,
      iata:iata||undefined,aliases,source:recordUrl(token)}
  })
}

/** "*" contains scheduled airports and selected railheads. A country code
 * loads the full offline station set for that territory on demand. */
export async function loadTransport(code='CN'):Promise<TransportStop[]>{
  const scope=code.trim().toUpperCase()
  if(scope!=='*'&&!/^[A-Z]{2}$/.test(scope))throw Error('无效的交通区域')
  const found=buffers.get(scope)
  if(found)return found
  const file=scope==='*'?'world':scope.toLowerCase()
  const pending=fetchBytes('/global/transport/'+file+'.bin').then(unpack<StopFile>)
    .then(data=>decodeStops(data,scope)).catch(e=>{buffers.delete(scope);throw e})
  // A visitor hopping between countries should not retain every rail database.
  if(buffers.size>=5)for(const key of buffers.keys())if(key!=='*'){buffers.delete(key);break}
  buffers.set(scope,pending)
  return pending
}

const fold=(s:string)=>s.normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f\s'’.,\-·_]/g,'')
  .replace(/[駅驛]/g,'站').replace(/機場/g,'机场').replace(/國際/g,'国际')

/** Search labels are in Chinese where available, plus original names,
 * transliterations and airport identifiers. No geocoding service is called. */
export async function findTransport(query:string,code='*',limit=24):Promise<TransportStop[]>{
  const q=fold(query)
  if(!q||limit<1)return []
  const matches:{s:TransportStop,score:number}[]=[]
  for(const s of await loadTransport(code)){
    let score=100
    for(const raw of [s.iata,s.name,s.local,...s.aliases]){
      if(!raw)continue
      const name=fold(raw),pos=name.indexOf(q)
      if(pos<0)continue
      score=Math.min(score,(name===q?0:pos?5:2)+(raw===s.iata?0:.1)+Math.min(1,name.length*.012))
    }
    if(score<100)matches.push({s,score})
  }
  matches.sort((a,b)=>a.score-b.score)
  return matches.slice(0,limit).map(v=>v.s)
}

/** Routing is precomputed from the public regional road graph in each
 * direction separately. Uncovered pairs deliberately have no road estimate. */
export async function getDriveRoute(stopId:string,areaId:string):Promise<DrivePair|undefined>{
  if(!/^[a-z0-9-]{1,48}$/.test(stopId)||!/^[a-z0-9-]{1,48}$/.test(areaId))return
  const data=await (routes??=fetchBytes('/global/transport/routes.bin').then(unpack<RouteFile>)
    .catch(e=>{routes=undefined;throw e}))
  if(data.v!==1||!data.pairs)throw Error('路线数据版本错误')
  const route=(id:string)=>data.pairs[stopId+'/'+id]
  if(areaId==='chongli'){
    // Keep a complete round trip to a single entrance on the joint map.
    const a=route('wanlong'),b=route('genting')
    if(!a||!b)return a||b
    return a.to.minutes+a.from.minutes<=b.to.minutes+b.from.minutes?a:b
  }
  return route(areaId==='yunding'?'genting':areaId)
}
