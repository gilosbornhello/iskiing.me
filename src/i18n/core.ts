/** Synchronous, dependency-free translations. The entry point registers just
 * the dictionaries for the current screen before it builds the UI. */
export const locales=['zh','en','ja','es','ar'] as const
export type Language=typeof locales[number]
export const tags={zh:'zh-CN',en:'en',ja:'ja',es:'es',ar:'ar'} as const
export const names={zh:'简体中文',en:'English',ja:'日本語',es:'Español',ar:'العربية'} as const
export type Lexicon=Record<string,[english:string,japanese:string,spanish:string,arabic:string]>
type Values=Record<string,string|number>
const storageKey='iskiing.language'
export function supported(raw?:string|null){
  const code=raw?.toLowerCase().split(/[-_]/)[0]
  return locales.find(locale=>locale===code)
}
// A URL may choose the language for this visit. Only a deliberate switch in
// the menu changes the long-term preference. Keep this order in launch.js.
export function remember(language:Language|'auto'){
  try{
    if(language==='auto')localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey,language)
  }catch{/* Private WebViews may only allow URL preferences. */}
}
const online=typeof location!=='undefined'&&location.protocol!=='file:'
export const explicitLanguage=online?supported(new URLSearchParams(location.search).get('lang')):undefined
function savedPreference(){
  if(online)try{return supported(localStorage.getItem(storageKey))}catch{/* Disabled storage */}
}
const preference=savedPreference()
// Nginx chooses a static entry page using only the connection's address.
// No IP address, country identifier or location permission reaches this code.
const regional=online&&typeof document!=='undefined'?supported(document.documentElement?.dataset?.regionLang):undefined
const prefs=typeof navigator==='undefined'?[]:navigator.languages?.length?navigator.languages:[navigator.language]
export const automaticLanguage:Language=online?regional??prefs.map(supported).find(Boolean)??'en':'zh'
export const automatic=!explicitLanguage&&!preference
export const lang=explicitLanguage??preference??automaticLanguage
export const direction=lang==='ar'?'rtl':'ltr'
if(typeof document!=='undefined'&&document.documentElement){
  document.documentElement.lang=tags[lang]
  document.documentElement.dir=direction
}
const slot=/\{([A-Za-z0-9_]+)\}/g
const escapePattern=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const exact=new Map<string,string>()
const patterns:{re:RegExp;parts:string[];value:string;weight:number;prefix:string;needle:string}[]=[]
const cache=new Map<string,string>()
export function register(lexicon:Lexicon|Record<string,string>){
  if(lang==='zh')return
  const column=locales.indexOf(lang)-1
  for(const [key,row] of Object.entries(lexicon)){
    const value=typeof row==='string'?row:row[column]
    if(!value)continue
    exact.set(key,value)
    const parts=key.split(slot)
    if(parts.length===1)continue
    const literals=parts.filter((_,i)=>i%2===0)
    if(!literals.join('').trim())continue
    const needle=literals.reduce((a,b)=>b.length>a.length?b:a)
    const pattern=literals.map(escapePattern).join('(.+?)')
    patterns.push({re:new RegExp('^'+pattern+'$','u'),parts:parts.filter((_,i)=>i%2===1),value,weight:literals.join('').length,prefix:literals[0],needle})
  }
  patterns.sort((a,b)=>b.weight-a.weight)
  cache.clear()
}

function fill(value:string,values:Values){
  return value.replace(slot,(whole,key)=>Object.prototype.hasOwnProperty.call(values,key)?String(values[key]):whole)
}
export function t(zh:string,values?:Values){
  const text=lang==='zh'?zh:exact.get(zh)??zh
  return values?fill(text,values):text
}

function translate(text:string,depth:number):string{
  if(!text||depth>4)return text
  const direct=exact.get(text)
  if(direct)return direct
  if(!/[\u3400-\u9fff]/.test(text))return text
  const clean=text.trim()
  if(clean!==text)return text.replace(clean,()=>translate(clean,depth+1))
  const transport=/^(.+?)(\s*[↑↓])$/.exec(text)
  if(transport)return translate(transport[1],depth+1)+transport[2]
  // Match short UI phrases only. Long user queries and full guide paragraphs
  // should use exact keys rather than running through every template.
  const route=/^([A-Za-z0-9][A-Za-z0-9-]{0,8}\s+)([\u3400-\u9fff].+)$/.exec(text)
  if(route&&exact.has(route[2]))return route[1]+exact.get(route[2])
  for(const p of patterns){
    if(text.length>440||p.prefix&&!text.startsWith(p.prefix)||!text.includes(p.needle))continue
    const hit=p.re.exec(text)
    if(!hit)continue
    const values:Values=Object.create(null)
    p.parts.forEach((part,i)=>{values[part]=translate(hit[i+1],depth+1)})
    return fill(p.value,values)
  }
  if(/\s[·|/×]\s|\n|　/.test(text))return text.split(/(\s+[·|/×]\s+|\n+|　+)/).map(v=>/[\u3400-\u9fff]/.test(v)?translate(v,depth+1):v).join('')
  return text
}
export function localize(text:string):string{
  if(lang==='zh'||!text)return text
  const known=exact.get(text)??cache.get(text)
  if(known!==undefined)return known
  const value=translate(text,0)
  if(cache.size>4096)cache.clear()
  cache.set(text,value)
  return value
}

const countryNames=new Map<string,string>()
let regions:Intl.DisplayNames|undefined
export function countryName(code:string,original=''){
  if(lang==='zh'&&original)return original
  // Keep the launch destination consistent with the five collection tabs.
  // Some WebViews supply longer region qualifiers even with style: 'short'.
  if(code==='CN')return {zh:'中国',en:'China',ja:'中国',es:'China',ar:'الصين'}[lang]
  if(!/^[A-Z]{2}$/.test(code))return original||code
  let name=countryNames.get(code)
  if(!name)try{
    regions??=new Intl.DisplayNames(tags[lang],{type:'region'})
    name=regions.of(code)
    if(name)countryNames.set(code,name)
  }catch{/* Use source labels on older embedded engines. */}
  return name||original||code
}
export function languageURL(url:string,language=lang){
  if(typeof location==='undefined')return url
  const dest=new URL(url,location.href)
  if(dest.origin!==location.origin)return url
  dest.searchParams.set('lang',language)
  return dest.href
}
