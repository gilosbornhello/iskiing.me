import {
  createElement, ArrowBigUpDash, ArrowUpLeft, ArrowUpRight, Award, ChevronsDown, ChevronsUp,
  CircleGauge, Compass, FastForward, Gamepad2, Ghost, Hand, History, Layers3,
  Play, Radio, RefreshCw, Route, Shirt, SkipForward, SlidersHorizontal, Sparkles,
  Timer, Trophy, TrendingDown, Undo2, type IconNode,
} from 'lucide'
import { explicitLanguage, lang, localize, t } from '../i18n/core'
import { icon, type Glyph } from '../ui/icons'
import { isLift, type Item } from '../data/resorts'
import type { TimeOfDay } from '../scene/world'
import type { Action, Phase } from './types'
import type { Session } from './session'
import type { Replay } from './replay'
import type { Echo } from './echo'
import type { RideLens } from './lens'
import type { RideSound } from './sound'

export interface Display {
  session:Session
  phase:Phase
  replay:Replay
  lens:RideLens
  echo:Echo
  sound:RideSound
  trick:Action
  snow:boolean
  day:TimeOfDay
  arrows:boolean
  clean:boolean
  menu:string
}

const jump:IconNode=[
  ['path',{d:'M3.5 17.5v1.1a2.5 2.5 0 0 0 2.5 2.5h12a2.5 2.5 0 0 0 2.5-2.5v-1.1M12 16V3m-5.6 5.6L12 3l5.6 5.6'}],
]
const arrows:IconNode=[
  ['path',{d:'m3 9 9-6 9 6m-18 6 9-6 9 6m-18 6 9-6 9 6'}],
]
const extra={launch:ArrowBigUpDash,nw:ArrowUpLeft,ne:ArrowUpRight,medal:Award,slow:ChevronsDown,
  fast:ChevronsUp,dial:CircleGauge,compass:Compass,rate:FastForward,game:Gamepad2,ghost:Ghost,grab:Hand,
  replay:History,stack:Layers3,start:Play,live:Radio,spin:RefreshCw,paths:Route,suit:Shirt,
  skip:SkipForward,settings:SlidersHorizontal,spark:Sparkles,timer:Timer,trophy:Trophy,slope:TrendingDown,
  flip:Undo2,jump,arrows}

export type SymbolName=keyof typeof extra|Glyph
export function art(name:SymbolName,size=19) {
  if (!(name in extra)) return icon(name as Glyph,size)
  return createElement(extra[name as keyof typeof extra],{
    'aria-hidden':'true',width:size,height:size,'stroke-width':1.95,fill:'none',
  }).outerHTML
}

export const safe=(v:string)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!)
export function titleOf(item:Item) {
  const name=localize(item.name)
  return isLift(item)||item.name===item.id?name:item.id+' '+name
}
// Unicode isolates keep a distance and its Latin unit together inside Arabic.
export const metric=(value:string)=>lang==='ar'?'\u2066'+value+'\u2069':value
export const short=(n:number)=>n>=1000?(n/1000).toFixed(2)+' km':Math.max(0,Math.round(n))+' m'
export const distance=(n:number)=>metric(short(n))
export function clock(n:number,detail=false) {
  const t=Math.max(0,n)
  const seconds=String(Math.floor(t%60)).padStart(2,'0')
  return Math.floor(t/60)+':'+seconds+(detail?'.'+Math.floor((t%1)*10):'')
}
export const pad=(n:number)=>String(n).padStart(2,'0')
export function text(node:HTMLElement,value:string) {
  if (node.textContent!==value) node.textContent=value
}
export function button(action:string,label:string,name:SymbolName,caption='',value='',className='') {
  label=t(label)
  caption=t(caption)
  const separator=lang==='zh'||lang==='ja'?'，':lang==='ar'?'، ':' · '
  const accessible=caption && !label.includes(caption)?caption+separator+label:label
  return '<button type="button" data-do="'+action+'" data-value="'+safe(value)+'" aria-label="'+
    safe(accessible)+'" title="'+safe(label)+'" class="'+className+'">'+art(name)+(caption?'<span>'+safe(caption)+'</span>':'')+'</button>'
}

export function target(view:string,s:Session,key=s.guide.key) {
  const u=new URLSearchParams({view,resort:s.options.resort})
  if (key) u.set('route',key)
  if (view==='play'||view==='race') u.set('gear',s.options.gear)
  const current=new URLSearchParams(location.search)
  if (explicitLanguage) u.set('lang',lang)
  const tour=current.get('tour')
  if (tour) u.set('tour',tour)
  return '?'+u.toString()
}

export function shareUrl(display:Display,choice?:{key:string;at:number}) {
  const {session:s,lens}=display
  const u=new URL(location.href)
  const q=new URLSearchParams(target(s.mode,s,choice?.key))
  const at=choice?.at??(s.skier?.race?s.skier.start/s.guide.length:s.guide.position)
  q.set('at',String(Number(at.toFixed(5))))
  q.set('camera',lens.mode)
  q.set('time',display.day)
  q.set('snow',display.snow?'1':'0')
  q.set('suit',s.options.suit)
  if(u.searchParams.get('look')==='ponytail')q.set('look','ponytail')
  if (s.options.skill && !choice) q.set('skill',s.options.skill)
  if (s.options.cruise && !choice) q.set('auto','1')
  if (display.trick!=='auto') q.set('trick',display.trick)
  if (s.lift && !s.lift.cabin) q.set('vehicle','chair')
  if (s.guide.leg && !choice) {
    const remaining=s.guide.plan.slice(s.guide.index)
    if (remaining[0] && s.guide.position<remaining[0].end-.0001) {
      remaining[0].start=s.guide.position
      q.set('plan',s.guide.net.encode(remaining))
    }
  }
  u.search=q.toString()
  u.hash=''
  return u.href
}
