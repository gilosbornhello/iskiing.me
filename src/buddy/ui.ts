import { createElement, ArrowLeft, RotateCcw, CalendarDays, Pencil,
  Check, PenLine, ShieldCheck, Sparkles, UserRound, ArrowUpRight, CircleSlash, ShieldAlert,
  Globe, HeartHandshake, LockKeyhole, MessageCircle, X, Ticket, Binoculars, Coffee, Camera,
  Route, MountainSnow, SlidersHorizontal, type IconNode } from 'lucide'
import { text, type Key } from './copy'
import type { Rider, Interest } from './trip'

const icons:Record<string,IconNode>={
  back:ArrowLeft, reset:RotateCcw, date:CalendarDays, edit:Pencil,
  check:Check, pen:PenLine, shield:ShieldCheck, agent:Sparkles, manual:UserRound, send:ArrowUpRight,
  limit:CircleSlash, block:ShieldAlert, globe:Globe, match:HeartHandshake, lock:LockKeyhole,
  chat:MessageCircle, close:X, ticket:Ticket, views:Binoculars, coffee:Coffee, photos:Camera,
  carving:Route, practice:MountainSnow, filter:SlidersHorizontal,
}
const cache=new Map<string,string>()
export function icon(key:string,size=18){
  const tag=key+size
  if(!cache.has(tag))cache.set(tag,createElement(icons[key],{width:size,height:size,'aria-hidden':'true','stroke-width':1.9}).outerHTML)
  return cache.get(tag)!
}

export function button(action:string,label:Key,kind='plain',symbol='',attributes=''){
  return `<button type="button" class="b-btn b-${kind}" data-b="${action}" ${attributes}>${symbol?icon(symbol,17):''}${text(label)}</button>`
}
export function chips(list:Interest[]){
  return `<span class="b-chips">${list.map(key=>`<span>${icon(key,14)}${text(key)}</span>`).join('')}</span>`
}

const colors={
  turns:['#f6dfcc','#f8682c','#3f1557','#fcaa49'],
  slow:['#d6edeb','#00887e','#094272','#39e1df'],
  fast:['#dce6fa','#3863b6','#2d326a','#ff977d'],
  cafe:['#f6d8e5','#bb4963','#713245','#ffce66'],
}
/** Original, non-identifying ski helmets. Curved highlights follow the visor. */
export function avatar(person:Rider){
  const [bg,cap,lens,shine]=colors[person.theme]
  return `<svg class="b-avatar" aria-hidden="true" viewBox="0 0 80 80">
    <circle cx="40" cy="40" r="40" fill="${bg}"/>
    <g transform="rotate(${person.gear==='board'?-7:6} 40 40)">
      <path d="M13 69 Q23 53 40 53 Q57 53 67 69 Q40 91 13 69" fill="${cap}"/>
      <path d="M22 36 Q20 65 40 67 Q60 65 58 36" fill="#18334a"/>
      <path d="M14 38 C14 1 66 1 66 38 L62 51 L18 51Z" fill="${cap}"/>
      <path d="M22 24 Q30 15 41 16" stroke="#ffffff" stroke-opacity=".55" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M13 35 H67 V45 H13" fill="#173047"/>
      <path d="M17 36 Q18 30 40 30 Q62 30 63 36 Q65 51 52 52 Q47 53 43 48 Q40 45 37 48 Q33 53 28 52 Q15 51 17 36" fill="${lens}" stroke="white" stroke-width="3"/>
      <path d="M20 36 Q34 32 59 35 L59 39 L50 37 L44 40 L39 37 L27 44 L21 43Z" fill="${shine}"/>
      <path d="m23 42 6-7m-2 11 9-12" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
      <path d="M31 57 H49" fill="none" stroke="#526476" stroke-width="3" stroke-dasharray="2.2 3"/>
      <path d="M35 69 L32 75 M45 69 L48 75" stroke="white" stroke-width="2"/>
    </g>
  </svg>`
}

export function identity(person:Rider){
  return `<div class="b-identity">${avatar(person)}
    <div><h3><bdi>${person.name}</bdi></h3>
    <p>${text(person.gear)} · ${text(person.level)}<span>${person.languages.map(text).join(' / ')}</span></p></div>
    <button type="button" data-b="report" data-id="${person.id}" title="${text('report')}" aria-label="${text('report')} · ${person.name}" class="b-icon">${icon('block')}</button>
  </div>`
}
