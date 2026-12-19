import { versioned } from '../loading'
import { asset } from '../data/assets'
import { itemLevel, levels, resort, isLift, type Item, type Atlas } from '../data/resorts'
import { t as tr } from '../i18n/core'
import { lineTitle, escapeText } from './labels'
import { RoutePlan, pathOf } from '../scene/plan'
import type { Guest } from '../scene/traffic'

const {width,height}=RoutePlan
let relief:HTMLImageElement|undefined
const pct=(v:number)=>(v*100).toFixed(3)+'%'

/** Static shaded contours and centre-lines, plus a single moving pointer.
 * The map is loaded on demand. Scrubbing the adjacent slider and pressing
 * the map both go through the shared traffic clock. */
export class Locator {
  private readonly el:HTMLElement
  private readonly dot:HTMLElement
  private readonly readout:HTMLElement
  private readonly plan:RoutePlan

  constructor(el:HTMLElement,atlas:Atlas,item:Item,companion:Item|undefined,seek:(v:number)=>void){
    this.el=el
    const plan=this.plan=new RoutePlan(item,companion)
    el.innerHTML=`
      <div class="map-paper" title="轻点线路调整位置">
        <canvas width="${3*width}" height="${3*height}" role="img" aria-label="${escapeText(tr('{line}位置图，正北朝上。可用上方进度条调整位置。',{line:lineTitle(item)}))}"></canvas>
        <span class="map-north" aria-hidden="true">N</span>
        <span class="map-pointer" aria-hidden="true"></span>
      </div>
      <div class="map-footer"><span>${isLift(item)?'距上站':'距终点'} <strong></strong></span><span>轻点线路跳转</span></div>`
    const canvas=el.querySelector('canvas')!
    this.dot=el.querySelector('.map-pointer')!
    this.readout=el.querySelector('strong')!
    const ctx=canvas.getContext('2d')!
    ctx.scale(3,3)
    ctx.lineJoin=ctx.lineCap='round'
    const draw=()=>{
      if(!canvas.isConnected)return
      ctx.clearRect(0,0,width,height)
      const bounds=atlas.locator
      if(bounds&&relief?.naturalWidth){
        const [x,y]=plan.project([bounds.north,0,bounds.west])
        ctx.drawImage(relief,x,y,bounds.width*plan.scale,bounds.height*plan.scale)
      }
      const stroke=(path:Path2D,color:string,size:number,dashes:number[]=[])=>{
        ctx.lineWidth=size
        ctx.strokeStyle=color
        ctx.setLineDash(dashes)
        ctx.stroke(path)
      }
      const outline=(route:Item)=>{
        const line=new Path2D()
        const pts=pathOf(route)
        line.moveTo(...plan.project(pts[0]))
        for(let i=1;i<pts.length;i++)line.lineTo(...plan.project(pts[i]))
        return line
      }
      for(const route of atlas.routes){
        if(route!==item&&route!==companion)stroke(outline(route),route.level==='park'?'#c48e694f':'#6b95ad6e',.78)
      }
      for(const lift of atlas.lifts){
        if(lift!==item&&lift!==companion)stroke(outline(lift),'#4a647db0',.9,[2.5,2.9])
      }
      if(companion){
        const leg=outline(companion)
        stroke(leg,'#ffffffe6',4.1)
        stroke(leg,levels[itemLevel(companion)].color,2.1,[4,3])
      }
      const route=outline(item),color=levels[itemLevel(item)].color
      stroke(route,'#fffffffa',6.4)
      stroke(route,color,3.35)
      for(const [x,y] of [plan.trace[0],plan.trace.at(-1)!]){
        ctx.beginPath()
        ctx.arc(x,y,3.45,0,Math.PI*2)
        ctx.fillStyle='white'
        ctx.fill()
        ctx.lineWidth=2
        ctx.strokeStyle=color
        ctx.stroke()
      }
    }
    if(atlas.locator&&!relief){
      relief=new Image()
      relief.src=versioned(asset(resort.base+'/locator.webp'))
    }
    if(relief&&!relief.complete)relief.addEventListener('load',draw,{once:true})
    draw()
    canvas.addEventListener('click',event=>{
      const b=canvas.getBoundingClientRect()
      const t=plan.locate((event.clientX-b.left)*width/b.width,(event.clientY-b.top)*height/b.height)
      seek(t)
    })
  }

  update(g:Guest,t:number){
    if(this.el.hidden)return
    const p=this.plan
    this.dot.style.left=pct((p.x+g.pos.z*p.scale)/width)
    this.dot.style.top=pct((p.y-g.pos.x*p.scale)/height)
    this.dot.style.transform='translate(-50%,-50%) rotate('+Math.atan2(g.direction.z,g.direction.x)+'rad)'
    const m=Math.round(p.remaining(t))
    const label=m>=1000?(m/1000).toFixed(2)+' km':m+' m'
    if(this.readout.textContent!==label)this.readout.textContent=label
  }
}
