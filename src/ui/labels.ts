import { isLift, itemLevel, keyOf, levels, type Item } from '../data/resorts'
import { explicitLanguage, lang, localize } from '../i18n/core'

/** Translate the name before adding its code. The public ID never changes. */
export function lineTitle(item:Item){
  const original=keyOf(item)
  if(lang==='zh')return original
  const name=localize(item.name)
  return original===item.name?name:item.id+' '+name
}

/** Accent-insensitive matching across both the local and translated names. */
export const fold=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670\s·-]/g,'')
export function searchKey(item:Item){
  const grade=levels[itemLevel(item)].title
  const label=isLift(item)?item.label??'':''
  return fold([item.id,item.name,grade,label,localize(item.name),localize(grade),localize(label)].join(' '))
}

export const escapeText=(str:string)=>str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const display=(str:string)=>escapeText(localize(str))

/** Global trail data can prepend these notices independently. */
export function trailNote(note:string){
  if(lang==='zh')return note
  const clauses=note.split(/(原图未分级，模拟按中级处理。|室内坡面与灯光采用模拟值。)/)
  return clauses.filter(Boolean).map(localize).join(lang==='ja'?'':' ')
}

/** Carry an explicit language through internal links in private WebViews. */
export function keepLanguage(q:URLSearchParams){
  if(explicitLanguage)q.set('lang',explicitLanguage)
  return q
}
