/** Audit a complete default crossing schedule at 12 Hz, including all endpoints. */
import { strict as assert } from 'node:assert'
import { atlas, skiers } from '../atelier/site.mjs'
const riders=atlas.routes.flatMap(skiers)
const hz=Number(process.env.HZ||12)
assert(hz>=1 && hz<=60)
const span=5
const neighbours=[-4097,-4096,-4095,-1,0,1,4095,4096,4097]
const cells=new Map()
const prior=new Int32Array(riders.length)
let closest=span,witness='',count=0
for(let frame=0;frame<=1200*hz;frame++){
  cells.clear()
  for(let i=0;i<riders.length;i++){
    const person=riders[i]
    if(frame)person.advance(1/hz)
    const p=person.pos
    const key=Math.floor(p.x/span)*4096+Math.floor(p.z/span)
    for(const offset of neighbours){
      for(let j=cells.get(key);j!==undefined&&j>=0;j=prior[j]){
        const other=riders[j]
        const d=p.distanceTo(other.pos)
        if(d<closest) {
          closest=d
          witness=[person.name,i,other.name,j,'at',(frame/hz).toFixed(3)+'s'].join(' ')
        }
        if(d<2.1)count++
      }
    }
    prior[i]=cells.get(key)??-1
    cells.set(key,i)
  }
}
console.log({hz,seconds:1200,positions:(1200*hz+1)*riders.length,closest:+closest.toFixed(4),witness,below2_1m:count})
assert.equal(count,0,'Guests share a position on the animated model')
