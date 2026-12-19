import {collections,galleryLink} from './series'
import {stories} from './stories'
import {launches} from './starts.generated'

export const sections:Record<string,[label:string,english:string,groups:string[]]>={
  CN:['中国','China',['新增','崇礼','吉林','新疆','黑龙江','北京','四川']],
  JP:['日本','Japan',['北海道','长野','新潟','东北']],
  EU:['欧洲','Europe',['奥地利','法国','瑞士','意大利']],
  NA:['北美','North America',['美国','加拿大','科罗拉多','犹他']],
  NZ:['新西兰','New Zealand',['南岛','北岛','仅地面提升','直升机']],
}
export const ranking='https://www.skiresort.com/en/ski-resorts/new-zealand/sorted/slope-length/'
// External piste distances apply only to the 24 ranked fields. The six
// helicopter scenes are outside the ranking and have no published length.
export const nzKm=[45,44,40,35,30,22,20,20,20,18,10.5,10,10,10,10,10,10,10,9,8,6.1,6,5,.3]
export const gallery=(key:string)=>galleryLink(collections[key][0])
export const scene=(view:string,id:string)=>'?view='+view+'&resort='+id+'&paused=0'
export function cruise(id:string,code?:string){
  return scene('play',id)+'&auto=1'+(code?'&route='+encodeURIComponent(code.split('~')[0])+'&plan='+encodeURIComponent(code):'')
}
export function carveLink(id:string,launch?:[string,number]){
  const [route,at]=launch??launches[id]??[stories[id].paths[0],0]
  return scene('play',id)+'&gear=board&look=ponytail&skill=extreme&auto=1&camera=chase&intro=carve&time=day&suit=%23f46332&route='+
    encodeURIComponent(route)+(at?'&at='+at:'')
}
export const relayLink=(zone:string)=>scene('show',collections[zone][0])+'&relay='+zone+'&speed=2'
