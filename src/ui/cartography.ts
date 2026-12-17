import { hasModel,modelId } from '../data/series'
import { asset } from '../data/assets'
import { fetchLayer, versioned } from '../loading'
import { isLift, keyOf, resort, useResort, type Resort, type Atlas } from '../data/resorts'
import { sheet, width, height, type XY, type Trace } from '../scene/sheet'
import { clamp } from '../scene/path'

type Drawn=ReturnType<typeof sheet>
const pair=(p:XY)=>p.map(n=>n.toFixed(1)).join(' ')
const label=(trace:Trace)=>keyOf(trace.item)

function lines({item,color,key,path}:Trace){
  const d='M'+path.map(pair).join(' ')
  const rope=isLift(item)
  const dashed=!rope&&item.source==='estimated'
  const ends=rope?[path[0],path.at(-1)!].map(p=>`<rect transform="translate(${pair(p)})" x="-5.8" y="-5.8" width="11.6" height="11.6" rx="1.8" fill="white" stroke="currentColor" stroke-width="3"/>`).join(''):''
  return `<g class="ski-line${rope?' rope':''}" data-trace="${key}" color="${color}">
    <path d="${d}" stroke="white" stroke-width="${rope?6:9}" />
    <path d="${d}" stroke="currentColor" stroke-width="${rope?3.2:5.2}" ${dashed?'stroke-dasharray="8,9"':''} />
    <path d="${d}" stroke="transparent" stroke-width="14"/>
    ${ends}</g>`
}

function pin(t:Trace){
  const {item,color,key,pin:{x,y,point,w,h}}=t
  const lead=x!==point[0]||y!==point[1]
    ?`<path d="M${pair(point)}L${x} ${y}" stroke="white" stroke-width="5"/><path d="M${pair(point)}L${x} ${y}" stroke="currentColor" stroke-width="2"/>
      <circle r="4" transform="translate(${pair(point)})" fill="currentColor" stroke="white" stroke-width="1.2"/>`:''
  return `<g class="ski-code" data-trace="${key}" color="${color}"><title>${label(t)}</title>${lead}
    <g transform="translate(${pair([x,y])})">
      <rect x="${-w/2-1}" y="${-h/2-1}" width="${w+2}" height="${h+2}" fill="currentColor" stroke="white" stroke-width="2.2" rx="${isLift(item)?13:5.5}"/>
      <text text-anchor="middle" y="5.4" font-weight="800" font-size="15.5" fill="white">${item.id}</text>
    </g>
  </g>`
}
export function mountain({traces,summit,unit}:Drawn){
  return `<svg xmlns="http://www.w3.org/2000/svg" id="flat-map" viewBox="0 0 ${width} ${height}" role="img" aria-label="${resort.name}线路图，正北朝上。编号和名称见线路表。">
    <g id="flat-viewport">
      <image id="flat-paper" href="${versioned(asset(resort.base+'/locator.webp'))}" width="${width}" height="${height}"/>
      <g stroke-linecap="round" stroke-linejoin="round" fill="none">${traces.map(lines).join('')}</g>
      <g transform="translate(${pair(summit)})" class="on-snow" fill="#0e3357">
        <path d="M-10 5 0 -12 10 5Z" fill="#113454" stroke="white" stroke-width="2.6"/>
        <text font-weight="750" text-anchor="end" x="-14" y="4">${resort.summit.name}</text>
        <text font-weight="800" text-anchor="end" x="-14" y="23" font-size="16">${resort.elevation.toLocaleString('en-US')} m</text>
      </g>
      ${traces.map(pin).join('')}
    </g>
    <g font-weight="800" fill="#193750" class="map-furniture">
      <g transform="translate(57 70)">
        <circle r="32" fill="#f6fcff" stroke="#718fa6" stroke-width="1" stroke-dasharray="2,5"/>
        <text text-anchor="middle" y="-39" font-size="18">N</text>
        <path d="M0 -25 10 16 0 9 -10 16Z" fill="#173758"/>
        <path d="M0 -25 10 16 0 9Z" fill="#fa5837"/>
      </g>
      <g id="flat-scale" transform="translate(32 ${height-50})" font-size="15">
        <path stroke="white" stroke-width="10" d="M0 0h${500*unit}"/>
        <rect width="${250*unit}" height="6" y="-3"/>
        <rect width="${250*unit}" x="${250*unit}" height="6" y="-3" stroke="currentColor" fill="white" stroke-width="2"/>
        <text y="-10" x="-3">0</text><text x="${250*unit}" y="-10" text-anchor="middle">250</text>
        <text x="${500*unit}" y="-10" text-anchor="middle">500 m</text>
      </g>
    </g>
  </svg>`
}

export async function loadMap(){
  const id=modelId(new URLSearchParams(location.search).get('resort'))
  const base=import.meta.env.MODE!=='miniature'&&hasModel(id)?'/resorts/'+id:resort.base
  const res=await fetchLayer(asset(base+'/atlas.json'))
  if(!res.ok)throw Error('线路资料暂时无法加载')
  const dataset=await res.json() as Atlas & {exhibit?:Pick<Resort,'id'|'name'|'english'|'region'|'base'|'summit'|'elevation'>}
  if(dataset.exhibit&&dataset.exhibit.id===id&&hasModel(id))useResort({...resort,...dataset.exhibit})
  if(!dataset.locator||dataset.version!==1)throw Error('暂未提供平面底图')
  return sheet(dataset)
}

/** Pan or zoom the map, but never the north arrow. The graphics use native SVG
 * hit testing. Native page scrolling stays available outside the map on touch. */
export function panZoom(svg:SVGSVGElement,tap:(key:string)=>void){
  const scene=svg.querySelector('#flat-viewport')!
  const ruler=svg.querySelector('#flat-scale')!
  let z=1,x=0,y=0
  const paint=()=>{
    x=clamp(x,width*(1-z),0);y=clamp(y,height*(1-z),0)
    scene.setAttribute('transform',`translate(${x} ${y}) scale(${z})`)
    ruler.setAttribute('visibility',z>1.001?'hidden':'visible')
    svg.classList.toggle('magnified',z>1.001)
  }
  const magnify=(factor:number,px=width/2,py=height/2)=>{
    const target=clamp(z*factor,1,4)
    x=px+(x-px)*target/z;y=py+(y-py)*target/z
    z=target;paint()
  }
  const local=(e:MouseEvent)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
  const inputs=new Map<number,DOMPoint>()
  const d=(a:DOMPoint,b:DOMPoint)=>Math.hypot(a.x-b.x,a.y-b.y)
  let down=new DOMPoint(),key='',moved=false
  svg.addEventListener('pointerdown',e=>{
    if(e.button||inputs.size>=2)return
    const pt=local(e)
    moved=inputs.size>0
    key=(e.target as Element).closest('[data-trace]')?.getAttribute('data-trace')||''
    down=pt
    inputs.set(e.pointerId,pt)
    svg.setPointerCapture(e.pointerId)
  })
  svg.addEventListener('pointermove',e=>{
    const prev=inputs.get(e.pointerId)
    if(!prev)return
    const cur=local(e)
    if(!moved&&d(down,cur)<8)return
    moved=true
    const other=[...inputs.values()].find(p=>p!==prev)
    if(other){
      magnify(d(cur,other)/Math.max(1,d(prev,other)),other.x,other.y)
    }else{
      x+=cur.x-prev.x;y+=cur.y-prev.y;paint()
    }
    inputs.set(e.pointerId,cur)
  })
  const end=(e:PointerEvent)=>{
    if(!inputs.delete(e.pointerId))return
    if(e.type==='pointerup'&&!moved)tap(key)
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)svg.addEventListener(type,end)
  svg.addEventListener('wheel',e=>{
    e.preventDefault()
    const p=local(e)
    magnify(Math.exp(clamp(-e.deltaY*(e.deltaMode===1?.039:.0018),-.53,.53)),p.x,p.y)
  },{passive:false})
  return {
    adjust:(action:string)=>magnify(action==='in'?1.38:action==='out'?1/1.38:1/z),
    fit:(p:XY)=>{if(z>1.01){x=width/2-z*p[0];y=height/2-z*p[1];paint()}},
  }
}
