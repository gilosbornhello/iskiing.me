import { isLift, itemKey, itemLevel, publicItems, resort, type Atlas, type Item } from '../data/resorts'
import { Polyline } from './path'

/** Orthographic companion to the 3D exhibit. Metres, east right and north up.
 * The scale bar and the centres of the station symbols use this same transform.
 * Lay out text before any zoom so that it never jumps between parallel routes. */
export const ink={easy:'#00704b',intermediate:'#0659c9',advanced:'#10283d',park:'#b3470a',lift:'#b52941'}
export type XY=[number,number]
type Box={x:number,y:number,w:number,h:number,point?:XY}
export type Pin=Box&{point:XY;from?:number}
export type Trace={item:Item;key:string;line:Polyline;length:number;path:XY[];color:string;pin:Pin}
export const width=800
export const height=960
const centers=[0,.06,-.06,.12,-.12,.18,-.18,.24,-.24,.30,-.30,.36,-.36,.42,-.42,.48,-.48,.54,-.54,.6,-.6,.66,-.66,.72,-.72]

export function sheet(atlas:Atlas){
  const area=atlas.locator!
  const unit=width/area.width
  if(Math.abs(area.height*unit-height)>1)throw Error('底图长宽与范围不一致')
  const pixel=(north:number,east:number):XY=>[(east-area.west)*unit,(area.north-north)*unit]
  const summit=pixel(resort.summit.point[0],resort.summit.point[2])
  const features:Box[]=[
    {x:69,y:78,w:78,h:112},
    {x:108,y:895,w:181,h:74},
    {x:summit[0]-31,y:summit[1]+12,w:87,h:51},
  ]
  const traces=publicItems(atlas).map((item):Trace=>{
    const points=isLift(item)?item.loop.slice(0,item.upSamples):item.points
    const path=points.map(([n,,e])=>pixel(n,e))
    const line=new Polyline(points,true)
    if(isLift(item))for(const [x,y] of [path[0],path[path.length-1]])features.push({x,y,w:14,h:14})
    const w=item.id.length>=3?48:38
    return {item,key:itemKey(item),line,length:line.length,path,color:ink[itemLevel(item)],
        pin:{x:-500,y:-500,w,h:24,point:[-500,-500]}}
  })

  // A ski-pass region can contain several thousand piste segments. At
  // these densities the small printable layout can't assign every label a
  // readable position. Reserve non-overlapping codes per zoom level, longest
  // first. A selected line always has an anchor even in the densest basin.
  if(traces.length>96){
    const priority=[...traces].sort((a,b)=>b.length-a.length)
    for(const {pin,line} of priority){
      pin.point=line.sample(line.length*.5,{set:(x,_y,z)=>pixel(x,z)})
      ;[pin.x,pin.y]=pin.point
      pin.from=Infinity
    }
    for(const scale of [1,2,4,8,16,32]){
      const taken=new Set<number>()
      const stamp=(x:number,y:number)=>Math.round(x*scale/32)*4096+Math.round(y*scale/17)
      const reserve=(x:number,y:number)=>{
        const k=stamp(x,y)
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)taken.add(k+i*4096+j)
      }
      for(const {pin} of priority)if((pin.from??Infinity)<scale)reserve(pin.x,pin.y)
      for(const {pin,line} of priority){
        if((pin.from??Infinity)<scale)continue
        for(const f of [.5,.29,.71,.13,.87]){
          const point=line.sample(line.length*f,{set:(x,_y,z)=>pixel(x,z)})
          const [x,y]=point
          if(taken.has(stamp(x,y))||Math.abs(x-summit[0]+25/scale)*scale<75&&Math.abs(y-summit[1])*scale<45)continue
          pin.point=point
          pin.x=x;pin.y=y;pin.from=scale
          reserve(x,y)
          break
        }
      }
    }
    return {traces,summit,unit}
  }

  const contours=new Map<number,{id:number,x:number,y:number}[]>()
  for(const [id,trace] of traces.entries())for(const [x,y] of trace.path){
    const tile=64*Math.floor(x/32)+Math.floor(y/24)
    if(!contours.has(tile))contours.set(tile,[])
    contours.get(tile)!.push({id,x,y})
  }
  const close=new Set<number>()
  const ordered=[...traces].sort((a,b)=>a.length-b.length)
  // Short routes have fewer candidate positions. Optimise in that order,
  // then move longer captions back towards their preferred centre as space allows.
  const positions=ordered.map(({key,line,pin})=>{
    const priority=resort.anchors?.[key]??.5
    const pool:{x:number,y:number,point:XY,cost:number}[]=[]
    for(const step of centers){
      const t=priority+step
      if(t<.09||t>.91)continue
      const point=line.sample(line.length*t,{set:(x,_y,z)=>pixel(x,z)})
      const [x,y]=point
      for(const [dx,dy] of [[0,0],[0,35],[0,-35],[-43,0],[43,0],[-39,29],[39,-29],[-39,-29],[39,29],[0,61],[0,-61],[69,0],[-69,0]]){
        const cx=x+dx,cy=y+dy
        if(cx<pin.w/2+8||cy<22||cx+pin.w/2>width-8||cy>height-22)continue
        let cost=step*step*230+(dx||dy?90+Math.hypot(dx,dy):0)
        close.clear()
        const tile=64*Math.floor(cx/32)+Math.floor(cy/24)
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
          const pts=contours.get(tile+i*64+j)
          if(!pts)continue
          for(const p of pts)if(Math.abs(p.x-cx)<pin.w*.5+3&&Math.abs(p.y-cy)<17
            && traces[p.id].line!==line)close.add(p.id)
        }
        cost+=18*close.size
        pool.push({x:cx,y:cy,point,cost})
      }
    }
    return pool.sort((a,b)=>a.cost-b.cost)
  })
  for(let pass=0;pass<3;pass++){
    ordered.forEach(({pin},idx)=>{
      let best=Infinity
      for(const candidate of positions[idx]){
        let score=candidate.cost
        if(score>best)break
        const {x,y,point}=candidate
        for(const other of features){
          if(other===pin)continue
          // Keep leader endpoints visible near shared or parallel sections.
          if(Math.abs(point[0]-other.x)<other.w*.5+9&&Math.abs(point[1]-other.y)<other.h*.5+9)score+=1800
          if(other.point&&Math.abs(other.point[0]-x)<pin.w*.5+9&&Math.abs(other.point[1]-y)<pin.h*.5+9)score+=1800
          const dx=Math.abs(x-other.x)-(pin.w+other.w)*.5
          const dy=Math.abs(y-other.y)-(pin.h+other.h)*.5
          if(dx<6&&dy<6)score+=10000+(6-dx)*(6-dy)
          else if(dx<32&&dy<22)score+=(32-dx)*(22-dy)*.052
        }
        if(score<best){
          best=score
          pin.x=x;pin.y=y;pin.point=point
        }
      }
      if(!pass)features.push(pin)
    })
  }
  return {traces,summit,unit}
}
