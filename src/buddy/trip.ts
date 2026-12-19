import type { Language } from '../i18n/core'

export const resorts=['genting','niseko','whistler','w654498540','w543650275'] as const
export const levels=['beginner','steady','advanced'] as const
export const interests=['carving','photos','coffee','views','practice'] as const
export const slots=['satAM','satPM','sunAM','sunPM'] as const
export const channels=['wechat','whatsapp'] as const
export type Resort=typeof resorts[number]
export type Interest=typeof interests[number]
export type Channel=typeof channels[number]
type Slot=typeof slots[number]
type Level=typeof levels[number]

export interface Trip {
  resort:Resort
  slot:Slot
  level:Level
  language:Language
  interests:Interest[]
}
const examples:Record<Language,Resort>={zh:'genting',en:'whistler',ja:'niseko',es:'w654498540',ar:'w543650275'}
export function newTrip(language:Language):Trip{
  return {resort:examples[language],slot:'satAM',level:'steady',language,interests:['carving','photos']}
}

const names:Record<Resort,string[]>={
  genting:['Yuki','Kai','Juno','Momo'],
  niseko:['Aki','Haru','Rio','Nagi'],
  whistler:['Sky','Fin','Alex','Robin'],
  w654498540:['Luz','Jan','Cris','Sol'],
  w543650275:['Noor','Jad','Dana','Zein'],
}
const local:Record<Resort,Language>={genting:'zh',niseko:'ja',whistler:'en',w654498540:'es',w543650275:'ar'}

interface Style {
  gear:'skis'|'board'
  level:Level
  slots:Slot[]
  interests:Interest[]
  extra:Language
  channels:Channel[]
  details:boolean
  theme:'turns'|'slow'|'fast'|'cafe'
}
const styles:Style[]=[
  {gear:'board',level:'steady',slots:['satAM','sunAM'],interests:['carving','photos','coffee'],extra:'ja',channels:['wechat','whatsapp'],details:true,theme:'turns'},
  {gear:'skis',level:'beginner',slots:['satAM','satPM'],interests:['photos','views','practice'],extra:'es',channels:['wechat','whatsapp'],details:true,theme:'slow'},
  {gear:'skis',level:'advanced',slots:['satAM','sunPM'],interests:['carving','practice'],extra:'zh',channels:['whatsapp'],details:true,theme:'fast'},
  {gear:'board',level:'steady',slots:['satPM','sunAM'],interests:['coffee','views','photos'],extra:'ar',channels:['wechat'],details:false,theme:'cafe'},
]

export interface Rider extends Style {
  id:string
  resort:Resort
  name:string
  languages:Language[]
}
/** Fixed, invented profiles and appointments. This module has no account,
 * location, contact, payment or messaging integration. */
export const riders:Rider[]=resorts.flatMap(resort=>styles.map((style,i)=>({
  ...style, resort, id:resort+'-'+i, name:names[resort][i],
  languages:[...new Set<Language>([local[resort],'en',style.extra])],
})))

export interface Suggestion {
  person:Rider
  sameLevel:boolean
  shared:Interest[]
}

export function shortlist(trip:Trip,excluded:ReadonlySet<string>):Suggestion[]{
  const results:Suggestion[]=[]
  for(const person of riders){
    if(excluded.has(person.id)||trip.resort!==person.resort||!person.slots.includes(trip.slot))continue
    if(!person.languages.includes(trip.language)||Math.abs(levels.indexOf(person.level)-levels.indexOf(trip.level))>1)continue
    const shared=trip.interests.filter(i=>person.interests.includes(i))
    if(shared.length)results.push({person,sameLevel:trip.level===person.level,shared})
  }
  return results.sort((a,b)=>b.shared.length-a.shared.length||Number(b.sameLevel)-Number(a.sameLevel))
}
