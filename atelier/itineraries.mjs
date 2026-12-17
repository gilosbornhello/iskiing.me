/** A route here is a recommendation for a model, never a report on resort
 * operations. The generator insists on the actual downhill graph, in both
 * mesh resolutions. When snow tracks meet halfway, the two clocks at the
 * intersection matter just as much as the IDs. */
import { strict as assert } from 'node:assert'
import { createNetwork } from '../src/lodge/network.ts'
import { isLift } from '../src/data/resorts.ts'

const norm=value=>Math.round(value*1e5)/1e5

export function loops(net, area) {
  const options=[]
  for(const [lift,item] of net.items) {
    if(!isLift(item))continue
    const multiplier=item.surface?.48:1
    const add=(legs,metres,transfer)=>{
      const score=(Math.min(4000,metres)+Math.min(710,metres)*.7)*multiplier/
        ((1+.19*(legs.length-2))*(1+transfer/320))
      options.push({legs,metres,transfer,score,surface:!!item.surface})
    }
    const travel=(chain,metres,gap,budget)=>{
      const leg=chain.at(-1)
      const line=net.items.get(leg.key)
      for(const edge of net.exits(leg.key)) {
        if(edge.at<=leg.start+.015 || (edge.at-leg.start)*net.length(leg.key)<Math.min(65,net.length(leg.key)*.62))continue
        if(edge.gap>155||edge.from===edge.to||edge.to!==lift&&chain.some(step=>step.key===edge.to))continue
        const taken=chain.slice(0,-1).concat({...leg,end:edge.at})
        const distance=metres+(isLift(line)?0:(edge.at-leg.start)*line.length)
        const total=gap+edge.gap
        if(edge.to===lift){
          if(distance>40)add(taken,distance,total)
        }else if(chain.length<5&&budget.n-->0) {
          travel(taken.concat({key:edge.to,start:edge.enter,end:1}),distance,total,budget)
        }
      }
    }
    // Bound branching on the largest European networks. Enumerate every
    // first exit, even if an earlier branch has thousands of variations.
    for(const e of net.exits(lift)){
      if(e.gap>155)continue
      travel([{key:lift,start:0,end:e.at},{key:e.to,start:e.enter,end:1}],0,e.gap,{n:320})
    }
  }
  options.sort((a,b)=>b.score-a.score)
  assert(options.length,area.id+' missing circuit')
  return options
}

function keyOf(option){return option.legs.map(l=>l.key).join('/')}
export function choose(board,area,requested) {
  const net=createNetwork(board.atlas)
  const choices=loops(net,area)
  const byLength=choices.find(t=>!t.surface&&t.metres>800)??choices.find(t=>!t.surface)??choices[0]
  const primary=requested?choices.find(t=>keyOf(t)===requested):byLength
  assert(primary,area.id+' unavailable '+requested+' '+choices.map(keyOf).slice(0,6))
  const base=primary.legs[0].key
  assert(base[0]==='L')
  const routes=primary.legs.slice()
  let length=primary.metres
  // Compact club hills can use more than one descent back to the same tow.
  for(const option of choices){
    if(length>800||routes.length>=9)break
    if(option.legs[0].key!==base || option.legs.some(x=>x.key[0]!=='L'&&routes.some(k=>k.key===x.key)))continue
    length+=option.metres
    routes.push(...option.legs)
  }
  const first=routes.findIndex(l=>!l.key.startsWith('L'))
  assert(first>=1 && !routes.at(-1).key.startsWith('L'),area.id)
  const descent=routes.slice(first).filter(l=>l.key[0]!=='L')
  // An open run starts on snow, boards after the first descent and ends
  // on snow. Prefer a different second descent in the same valley.
  const other=choices.find(t=>t.legs[0].key===base&&t.legs.slice(1).every(
    l=>!l.key.startsWith('L')&&!descent.some(d=>d.key===l.key))&&t.metres>Math.min(primary.metres*.55,650))
  const lastLeg=other?.legs??primary.legs
  const trip=routes.slice(first).concat(routes.slice(first).some(l=>l.key[0]==='L')?[]:lastLeg)
  const plan=net.encode(trip)
  const route=net.encode(routes)
  assert.equal(net.encode(net.decode(plan)),plan,area.id+' plan')
  assert.equal(net.encode(net.decode(route)),route,area.id+' ring')
  assert.equal(net.encode(net.decode(route+','+route)),route+','+route,area.id+' closure')
  return {plan,route,cycle:routes.map(l=>[l.key,norm(l.start),norm(l.end)]),length:Math.round(length),
    primary:keyOf(primary),rank:choices.length,hero:routes[first].key,lift:base.slice(1)}
}
