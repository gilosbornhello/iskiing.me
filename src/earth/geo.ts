import { countryName, explicitLanguage, lang, localize } from '../i18n/core'
import destinations from './destinations.json'
import { findArea, loadCatalog, loadScenarios, validAreaId, type GlobalArea } from '../global/catalog'

export type Area = GlobalArea
export const facts=destinations
export const featured=destinations.picks as Area[]
export const home=featured[0]
export const deg=Math.PI/180
export const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
export const wrap=(lon:number)=>((lon+180)%360+360)%360-180
export const fmt=(v:number)=>v.toLocaleString('en-US')
export const plain=(v:unknown)=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]!))
export function display(a:Area){
  const name=a.named?a.name:a.city||a.region||a.name
  if(lang==='zh')return name
  const translated=localize(name)
  if(translated!==name||!a.named)return translated
  return /[\u3400-\u9fff]/.test(name)&&a.local&&(!/[\u3400-\u9fff]/.test(a.local)||lang==='ja'&&a.code==='JP')?a.local:name
}
export const city=(a:Area)=>[countryName(a.code,a.country),localize(a.region||''),localize(a.city||'')].filter((v,i,row)=>v&&row.indexOf(v)===i).join(' · ')
export const measure=(v:number)=>v<1?Math.round(v*1000)+' m':v.toLocaleString('en-US',{maximumFractionDigits:v<50?1:0})+' km'
export function url(view:string,id?:string,extra:Record<string,string|number|boolean|undefined>={}){
  const params=new URLSearchParams({view})
  if(id)params.set('resort',id)
  for(const [key,v]of Object.entries(extra))if(v!==undefined&&v!==false&&v!=='')params.set(key,v===true?'1':String(v))
  if(explicitLanguage)params.set('lang',lang)
  return '?'+params
}
export const archivePoint=(id:string)=>id==='yunding'?'genting':id
export const preset=(id:string)=>featured.find(a=>a.id===archivePoint(id))
export async function resolve(id:string){
  if(!validAreaId(id))return
  if(id.startsWith('nz-'))return (await loadScenarios()).find(a=>a.id===id)
  return preset(id)??findArea(await loadCatalog(),id)
}
export const regionList=[
  ['亚洲','CN JP KR KP IN PK AF IR IQ IL JO LB AE AZ KG TJ KZ UZ MN TR AM GE NP SA CY'],
  ['北美洲','CA US MX GL'],
  ['南美洲','AR CL BO BR PE'],
  ['大洋洲','AU NZ'],
  ['非洲','MA LS ZA DZ'],
] as const
export function continent(code:string){
  return regionList.find(([,codes])=>codes.split(' ').includes(code))?.[0]??'欧洲'
}
export const journeyStops=destinations.stops.map(stop=>preset(stop.id)!)
export interface Geo {lat:number;lon:number}
export function distance(a:Geo,b:Geo) {
  const s=Math.sin((b.lat-a.lat)*deg*.5)**2+Math.cos(a.lat*deg)*Math.cos(b.lat*deg)*Math.sin((b.lon-a.lon)*deg*.5)**2
  return 12742.018*Math.asin(Math.sqrt(clamp(s,0,1)))
}
export function bearing(a:Geo,b:Geo) {
  const l=(b.lon-a.lon)*deg
  const x=Math.cos(a.lat*deg)*Math.sin(b.lat*deg)-Math.sin(a.lat*deg)*Math.cos(b.lat*deg)*Math.cos(l)
  const y=Math.sin(l)*Math.cos(b.lat*deg)
  const angle=(Math.atan2(y,x)/deg+360)%360
  return ['北','东北','东','东南','南','西南','西','西北'][Math.round(angle/45)%8]
}
export function latitude(v:number) {return Math.abs(v).toFixed(2)+'°'+(v>=0?'N':'S')}
export function longitude(v:number) {return Math.abs(v).toFixed(2)+'°'+(v>=0?'E':'W')}
export function searchKey(s:string){
  return s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f\s.'’‘·\-_/×]/g,'').replace(/(滑雪场|滑雪度假区)$/, '')
}
export function project(center:Geo,point:Geo){
  const lat=point.lat*deg,s=Math.sin(lat),c=Math.cos(lat)
  const t=deg*(point.lon-center.lon),d=c*Math.cos(t)
  const up=Math.sin(center.lat*deg),ahead=Math.cos(center.lat*deg)
  return {x:c*Math.sin(t),y:ahead*s-up*d,z:up*s+ahead*d}
}
export function unproject(center:Geo,x:number,y:number):Geo|undefined{
  const square=1-x*x-y*y
  if(square<0)return
  const z=Math.sqrt(square),s=Math.sin(center.lat*deg),c=Math.cos(center.lat*deg)
  return {lon:wrap(center.lon+Math.atan2(x,z*c-y*s)/deg),lat:Math.asin(clamp(z*s+y*c,-1,1))/deg}
}
