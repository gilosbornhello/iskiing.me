import { versioned } from '../loading'
import { worldIds } from './series'
import completed from './completed.json'

export interface WorldStop {
  id:string; code:string; country:string; name:string; english:string; region:string; aliases:string
  km:number; drop:number; runs:number; lifts:number; aerial:number; lit:number
  grades:[number,number,number,number]; indoor:boolean
  riders:number; carriers:number; descent:number; launch:[string,number]; plan:string
}
type Directory={date:string;rows:WorldStop[]}
let pending:Promise<Map<string,WorldStop>>|undefined

export function loadDirectory(){
  return pending??=fetch(versioned('/lodge/world.json')).then(async r=>{
    if(!r.ok)throw Error('雪场名单加载失败')
    const data=await r.json() as Directory
    const byId=new Map(data.rows.map(a=>[a.id,a]))
    if(data.date!==completed.date||data.rows.length!==completed.total||byId.size!==worldIds.length||worldIds.some(id=>!byId.has(id)))throw Error('雪场名单版本不一致')
    return byId
  }).catch(e=>{pending=undefined;throw e})
}
