import { itemKey, itemLevel, levels, type Category, type Item, type Level } from './resorts'

export const groups:Level[]=['easy','intermediate','advanced','park','lift']
export type Lineup={order:string[], index:number}
const normalize=(str:string)=>str.replace(/\s/g,'').toLowerCase()

/** Index order is also play order. Keep non-numbered practice slopes at the
 * bottom of their own difficulty group, even if the source changes order. */
export function matching(items:Item[],filter:Category='all',query=''){
  const text=normalize(query)
  return groups.flatMap(level=>{
    if(filter!=='all'&&filter!==level)return []
    return items.filter(item=>itemLevel(item)===level
      &&normalize(item.id+item.name+levels[level].title).includes(text))
      .sort((a,b)=>Number('source' in a&&a.source==='practice')-Number('source' in b&&b.source==='practice'))
  })
}

/** Share links select registered identifiers only. Order and initial position
 * are independent so a copied link can resume in the middle of a sequence. */
export function lineupFrom(items:Item[],params:URLSearchParams):Lineup|undefined{
  const group=params.get('level') as Level
  const ids=matching(items,groups.includes(group)?group:'all').map(itemKey)
  const choices=params.get('list')?.slice(0,500).toUpperCase().split(',').map(key=>key.trim())
  const order=choices?[...new Set(choices.filter(key=>ids.includes(key)))]:ids
  const index=Math.max(0,order.indexOf(params.get('route')||''))
  return order.length?{order,index}:undefined
}
export function stepThrough({order,index}:Lineup,n:number):Lineup{
  return {order,index:((index+n)%order.length+order.length)%order.length}
}

export function storeOrder(q:URLSearchParams,items:Item[],lineup:Lineup){
  const order=lineup.order.join(',')
  if(matching(items).map(itemKey).join(',')===order)return
  const entire=groups.find(g=>matching(items,g).map(itemKey).join(',')===order)
  if(entire)q.set('level',entire)
  else q.set('list',order)
}
