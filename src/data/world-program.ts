import { versioned } from '../loading'
import { stories, circuits, type MountainStory } from './stories'
import { cuts } from './cuts.generated'
import { launches } from './starts.generated'

/** Extra programmes are independent, versioned files. The globe, skier and
 * printable trail map never have to load the camera paths for every mountain. */
export interface WorldProgram {
  v:1
  date:string
  id:string
  story:MountainStory
  pair:[string,string]
  cuts:Record<number,[number,number]>
  launch:[string,number]
  plan:string
  descent:number
}

export function installProgram(p:WorldProgram){
  stories[p.id]=p.story
  circuits[p.id]=p.pair
  cuts[p.id]=p.cuts
  launches[p.id]=p.launch
}

export async function ensureProgram(id:string){
  if(Object.prototype.hasOwnProperty.call(stories,id))return
  if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id))throw Error('无效的雪场编号')
  const response=await fetch(versioned('/resorts/'+id+'/program.json'))
  if(!response.ok)throw Error('雪场导览加载失败')
  const program=await response.json() as WorldProgram
  if(program.v!==1||program.id!==id||program.story?.paths?.length!==8||
    program.story.lifts?.length!==3||!program.story.cycle?.length||!program.pair?.length){
    throw Error('雪场导览资料不完整')
  }
  installProgram(program)
}
