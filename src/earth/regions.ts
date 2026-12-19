import { localize } from '../i18n/core'
import { stories } from '../data/stories'
import { display, city, continent, searchKey, type Area, type Geo, wrap } from './geo'
import type { GlobalCatalog } from '../global/catalog'

export const filters=['全部','初级','中级','高级及以上','夜滑','室内','有索道'] as const
export function accepts(area:Area,filter:number){
  switch(filter){
    case 1:case 2:case 3:return area.grades[filter-1]>0
    case 4:return area.lit>0
    case 5:return area.indoor
    case 6:return area.lifts>0&&area.simulation!=='air'
    default:return true
  }
}
export function zone(a:Area){
  if(a.code==='CN'||a.code==='JP'||a.code==='AU'||a.code==='NZ')return a.country
  if(a.code==='RU')return '俄罗斯'
  const region=continent(a.code)
  if(region==='北美洲')return a.lon < -108 || a.lon>0?'北美西部':'北美东部'
  if(region==='欧洲'){
    if('AT CH LI FR IT DE SI'.split(' ').includes(a.code))return '阿尔卑斯周边'
    if('FI SE NO IS AX DK SJ'.split(' ').includes(a.code))return '北欧'
    if(a.lon<0)return '西欧'
    return '中东欧'
  }
  if(region==='亚洲')return a.lon<100?'中西亚':'东亚'
  if(region==='非洲')return a.lat>0?'非洲北部':'非洲南部'
  return region
}
export type PlaceKey='country'|'region'|'city'
export type PlacePath=string[]
export interface PlaceGroup{key:string,label:string,count:number,areas:Area[]}
export const levels:PlaceKey[]=['country','region','city']
export const levelNames=['国家和地区','省州','城市与区县','雪场']
const pathValue=(area:Area,n:number)=>area[levels[n]]||'未标注'+(n===1?'省州':'区县')
export function matches(a:Area,path:PlacePath){return path.every((k,i)=>pathValue(a,i)===k)}
const priority=['中国','日本','美国','加拿大','法国','瑞士','奥地利','意大利','德国','挪威','俄罗斯','瑞典']
export function categories(areas:Area[],depth:number){
  const groups=new Map<string,PlaceGroup>()
  if(depth>=3)return []
  for(const area of areas){
    const name=pathValue(area,depth)
    if(!groups.has(name))groups.set(name,{key:name,label:name,count:0,areas:[]})
    const group=groups.get(name)!
    group.count++
    group.areas.push(area)
  }
  const order=(s:string)=>{const i=priority.indexOf(s);return i<0?1000:i}
  return [...groups.values()].sort((a,b)=>(depth===0?order(a.label)-order(b.label):0)||b.count-a.count||a.label.localeCompare(b.label,'zh-CN'))
}

const pinyin:Record<string,string>={
 chongli:'yunlong wanlong yunding miyuan zhangjiakou chongli hebei',wanlong:'wan long zhangjiakou chongli hebei',
 genting:'yun ding miyuan yunding zhangjiakou chongli hebei',hemu:'ji ke pu lin jik epulin kanasi aletai xinjiang',
 niseko:'er shi gu 二世谷 北海道 niseko united',beidahu:'jilin beidahu 北大壶 吉林',
 thaiwoo:'taiwu zhangjiakou chongli',fulong:'chongli fulong zhangjiakou',qianhai:'qianhai shenzhen 室内',
 'trois-vallees':'les3vallees 三山谷',whistler:'惠斯乐 温哥华',xiling:'xiling xueshan sichuan',
}
const keys=new WeakMap<Area,{head:string[],more:string[],where:string}>()
function index(a:Area){
  if(!keys.has(a)){
    const card=stories[a.id]
    const head=[a.name,a.id,a.local,display(a),...(card?[card.name,card.english]:[])].map(searchKey)
    const more=[...a.aliases,card?.region,a.simulation==='air'?'直升机 heli-ski':undefined,pinyin[a.id],continent(a.code),zone(a),localize(continent(a.code)),localize(zone(a)),a.country,a.region,a.city].filter((v):v is string=>!!v).map(searchKey)
    keys.set(a,{head,more,where:searchKey(city(a))})
  }
  return keys.get(a)!
}
export function searchAreas(areas:Area[],query:string){
  const words=query.trim().split(/\s+/).map(searchKey).filter(Boolean)
  if(!words.length)return areas
  const score=(a:Area)=>{
    const {head,more,where}=index(a)
    let rank=0
    for(const q of words){
      if(head.includes(q))continue
      if(head.some(k=>k.startsWith(q))){rank++;continue}
      if(more.includes(q)||head.some(k=>k.includes(q))){rank+=2;continue}
      if(more.some(k=>k.includes(q))){rank+=3;continue}
      if(where.includes(q)){rank+=4;continue}
      return -1
    }
    return rank
  }
  return areas.map(a=>({a,rank:score(a)})).filter(v=>v.rank>=0)
    .sort((a,b)=>a.rank-b.rank||Number(b.a.named)-Number(a.a.named)||b.a.runs-a.a.runs)
    .map(v=>v.a)
}
export const indexCatalog=(c:GlobalCatalog)=>new Map([c.featured,...c.areas].map(a=>[a.id,a]))
/** Find the shortest longitude interval, including both sides of the date line. */
export function box(points:Geo[]){
  if(!points.length)return {lat:0,lon:0,width:360,height:180}
  const lons=points.map(p=>p.lon).sort((a,b)=>a-b)
  let lo=90,hi=-90
  for(const p of points){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat)}
  let gap=0,east=0
  for(let i=0;i<lons.length;i++){
    const size=(lons[i+1]??lons[0]+360)-lons[i]
    if(size>gap){east=lons[i];gap=size}
  }
  return {lat:(hi+lo)*.5,lon:wrap(east-(360-gap)*.5),width:360-gap,height:hi-lo}
}
