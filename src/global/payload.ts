import type { Vector } from '../data/resorts'
import { fetchBytes, unpack, validAreaId, type GlobalArea } from './catalog'
import type { RunInfo } from './site'

export type GridRecord=[number,number,number,number,number,number[],number?]
type Profile=[number|null,number|null,number]
type Trace<T>=[string,string,string,number,number,T,string,string[],number[]]

export interface SiteData {
  v:1
  id:string
  area:GlobalArea
  date:string
  origin:[number,number]
  metres:[number,number]
  span:[number,number]
  near:GridRecord
  far:GridRecord
  r:Trace<boolean|null>[]
  l:Trace<Profile>[]
}

export interface Path {
  id:string
  name:string
  area:string
  points:Vector[]
  length:number
  ground:number
  refs:string[]
}

export interface Slope extends Path {
  kind:RunInfo['kind']
  lit:boolean|null
  powder?:boolean
  width:number
}

export interface Rope extends Path {
  kind:string
  seats:number|null
  duration:number|null
  bubble:boolean
}

export async function fetchSite(id:string,progress:(n:number)=>void){
  if(!validAreaId(id))throw Error('无效的雪场编号')
  const bytes=await fetchBytes(id.startsWith('nz-')?'/resorts/'+id+'/site.bin':'/global/sites/'+id+'.bin')
  progress(.29)
  const data=await unpack<SiteData>(bytes)
  if(data.v!==1||!data.r?.length||data.id!==id||data.area.id!==id||!data.near||!data.far){
    throw Error('雪场数据不完整')
  }
  progress(.38)
  return data
}

function trace<T>(row:Trace<T>,owner:string):Path{
  const [id,name,,length,ground,,area,refs,deltas]=row
  let x=0,y=0,z=0
  const points:Vector[]=[]
  for(let i=0;i<deltas.length;i+=3){
    x+=deltas[i]
    z+=deltas[i+1]
    y+=deltas[i+2]
    points.push([x*.1,y*.1,z*.1])
  }
  return {id,name,area:area||owner,length,ground,points,refs}
}

export function readSlopes(site:SiteData):Slope[]{
  return site.r.map(row=>{
    const kind=row[2] as RunInfo['kind']
    const width=kind==='easy'||kind==='novice'?42:kind==='intermediate'?35:kind==='freeride'?21:28
    const path=trace(row,site.id)
    // Source lines have no reliable width tags. Leave Run.width null and keep
    // this gameplay-only corridor distinct from a measured dimension.
    const corridor=site.area.indoor?16:Math.max(8,Math.min(width,17+row[4]*.05))
    return {...path,kind,lit:row[5],width:corridor,powder:site.area.simulation==='air'}
  })
}

export function readRopes(site:SiteData):Rope[]{
  return site.l.map(row=>{
    const [seats,duration,bubble]=row[5]
    return {...trace(row,site.id),kind:row[2],seats,duration,bubble:!!bubble}
  })
}

export const atGrade=(grade:Slope['kind'])=>
  grade==='novice'||grade==='easy'?'easy':grade==='intermediate'||grade==='unknown'?'intermediate':'advanced'
