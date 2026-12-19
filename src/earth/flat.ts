import { lang, localize } from '../i18n/core'
import { Chart, LabelSpace, gridStep, initialChart, type Point, type Bounds } from './chart'
import { display, clamp, deg, fmt, measure, plain, wrap, type Area, type Geo } from './geo'
import { type Ground, type SkiLine } from './ground'
import { Reference } from './layers'
import { zone } from './regions'
import { icon } from './symbols'
import type { DriveLeg, TransportStop } from '../global/transport'

interface Hooks{
  group:(areas:Area[])=>void
  station:(stop:TransportStop)=>void
  area:(area:Area)=>void
  track:(line:SkiLine)=>void
  inspect:(p:Geo)=>void
}
interface Mark{
  key:string
  location:Point
  caption:string
  count?:number
  active?:boolean
  stop?:TransportStop
  hit:()=>void
}
type Stops={list:TransportStop[],focus?:TransportStop,road?:DriveLeg}
const style=(m:Mark)=>m.active?'hot':m.stop?'transit':'hill'

/** The world layer owns one canvas for geography, and a small set of accessible
 * DOM targets for place labels. Only draw after a gesture, resize or new layer. */
export class FlatMap{
  readonly chart=new Chart()
  readonly reference:Reference
  private readonly node:HTMLElement
  private readonly canvas:HTMLCanvasElement
  private readonly pins:HTMLElement
  private readonly ruler:HTMLElement
  private readonly hooks:Hooks
  private readonly g:CanvasRenderingContext2D
  private readonly space=new LabelSpace()
  private readonly pinNodes=new Map<string,HTMLButtonElement>()
  private readonly pointers=new Map<number,Point>()
  private readonly marks:Mark[]=[]
  private dots:{x:number,y:number,hit:()=>void}[]=[]
  private ro?:ResizeObserver
  private distance=0
  private moving=false
  private closed=false
  private raf=0
  private areas:Area[]=[]
  private selected?:Area
  private stops?:Stops
  private ground?:Ground
  private track=''
  private location?:Geo
  private start?:Point
  constructor(target:HTMLElement,hooks:Hooks){
    this.node=target
    this.hooks=hooks
    target.innerHTML=`<canvas tabindex="0" role="application" aria-label="雪场分布图，方向键移动，加减键缩放"></canvas><div class="a-marks"></div>
      <div class="a-scale"></div><div class="a-source"><a href="/global/credits.html">© OpenStreetMap 贡献者</a> · <a href="/planet/credits.txt">NASA · Natural Earth</a></div>`
    this.canvas=target.querySelector('canvas')!
    this.g=this.canvas.getContext('2d',{alpha:false})!
    this.pins=target.querySelector('.a-marks')!
    this.ruler=target.querySelector('.a-scale')!
    this.reference=new Reference(this.refresh)
    this.resize()
    this.attach()
  }
  private refresh=()=>{
    if(!this.closed&&!this.raf)this.raf=requestAnimationFrame(()=>{this.raf=0;this.draw()})
  }
  areaList(list:Area[]){this.areas=list;this.refresh()}
  select(a?:Area){
    if(!a||a.id!==this.selected?.id){this.ground=undefined;this.track=''}
    this.selected=a;this.location=undefined;this.refresh()
  }
  setGround(terrain:Ground,fit=true){
    this.ground=terrain
    if(fit)this.fit(terrain.corners,.33)
    else this.refresh()
  }
  get terrain(){return this.ground}
  showLine(line?:SkiLine){
    this.track=line?.key||''
    if(line)this.fit(line.points,.18)
    this.refresh()
  }
  transport(data?:Stops){this.stops=data;this.refresh()}
  mark(point?:Geo){this.location=point;this.refresh()}
  world(){this.chart.update(initialChart());this.refresh()}
  fit(points:Geo[],min=8){this.chart.fit(points,min,this.node.clientWidth<520?.71:.76);this.refresh()}
  zoom(ratio:number,p?:Point){
    const {chart:c}=this
    const mid=p||{x:c.width*.5,y:c.height*.5}
    c.pin(c.geo(mid),mid,c.center.zoom*ratio)
    if(c.center.zoom===1)this.world()
    this.refresh()
  }
  layers(kind:'borders'|'names'|'satellite'){
    const r=this.reference
    r[kind]=!r[kind]
    this.refresh()
    return r[kind]
  }
  destroy(){
    this.closed=true
    cancelAnimationFrame(this.raf)
    this.ro?.disconnect()
    window.removeEventListener('resize',this.resize)
  }
  private resize=()=>{
    if(this.closed)return
    const {clientWidth:w,clientHeight:h}=this.node
    if(w<2||h<2)return
    const c=this.chart
    const px=Math.min(window.devicePixelRatio||1,2.2,Math.sqrt(3200000/(w*h)))
    this.canvas.width=Math.round(w*px);this.canvas.height=Math.round(h*px)
    this.g.setTransform(px,0,0,px,0,0)
    c.width=w;c.height=h
    c.update(c.center)
    this.refresh()
  }
  private draw(){
    const {g,chart:c,space}=this
    const s=c.center
    space.reset()
    this.reference.background(g,c)
    this.ground?.paint(c,g,this.track)
    this.road()
    this.markers()
    this.reference.cities(g,c,space)
    const step=111.196*Math.cos(s.lat*deg)/c.sx
    const km=gridStep(step*(c.width<605?19:40))
    this.ruler.innerHTML=measure(km)+'<i style="width:'+(km/step).toFixed(1)+'px"></i>'
    this.node.dataset.zoom=s.zoom.toFixed(2)
  }
  private road(){
    const {stops,selected,g,chart}=this
    if(!stops?.focus||!selected)return
    const points=stops.road?.points.map(([lon,lat])=>chart.point(lon,lat))||[chart.xy(stops.focus),chart.xy(selected)]
    g.save();g.lineCap='round';g.lineJoin='round'
    g.beginPath()
    for(const [i,a] of points.entries()){
      if(i===0||Math.abs(a.x-points[i-1].x)>chart.sx*180)g.moveTo(a.x,a.y)
      else g.lineTo(a.x,a.y)
    }
    g.strokeStyle='#fff';g.lineWidth=6;g.stroke()
    if(!stops.road)g.setLineDash([5,6])
    g.strokeStyle=stops.road?'#075ec2':'#0f657a';g.lineWidth=3.2;g.stroke()
    if(stops.road){
      let previous:Point|undefined
      for(const pos of points){
        if(!previous){previous=pos;continue}
        const x=pos.x-previous.x,y=pos.y-previous.y
        if(Math.hypot(x,y)<50)continue
        if(chart.contains(pos)){
          g.save();g.translate(pos.x,pos.y);g.rotate(Math.atan2(y,x))
          g.beginPath();g.moveTo(-3,-3);g.lineTo(1,0);g.lineTo(-3,3)
          g.strokeStyle='#075ec2';g.lineWidth=4;g.stroke()
          g.strokeStyle='white';g.lineWidth=1.8;g.stroke();g.restore()
        }
        previous=pos
      }
    }
    g.restore()
  }
  private bunches(){
    const {chart:c}=this
    const world=c.center.zoom<2.15
    const bins=new Map<string,Area[]>()
    const coarse=c.width<600?49:70
    const side=c.center.zoom>1900?27:coarse
    for(const area of this.areas){
      const p=c.xy(area)
      if(!c.contains(p,6))continue
      if(!world&&this.selected?.id===area.id)continue
      const name=world?zone(area):Math.floor(p.x/side)+':'+Math.floor(p.y/side)
      const bin=bins.get(name)
      if(bin)bin.push(area);else bins.set(name,[area])
      this.dots.push({...p,hit:()=>this.hooks.area(area)})
    }
    for(const [key,areas] of bins){
      const n=areas.length
      let x=0,y=0
      for(const item of areas){
        const pt=c.xy(item);x+=pt.x;y+=pt.y
      }
      const head=areas[0]
      const closest=n===1?head:areas.find(a=>a.named)??head
      const title=n===1&&!world?display(head):world?key:
        areas.every(a=>a.region===head.region)&&head.region?head.region:
        areas.every(a=>a.code===head.code)?head.country:display(closest)
      this.marks.push({key:'g'+key,location:{x:x/n,y:y/n},caption:title,
        count:n>1?n:0,hit:()=>n>1?this.hooks.group(areas):this.hooks.area(head)})
    }
    const score=(a:Mark)=>a.caption==='中国'?1e5:a.caption==='日本'?5e4:a.count||0
    this.marks.sort((a,b)=>score(b)-score(a))
  }
  private markers(){
    const {g,chart:c,space,marks,stops}=this
    this.dots=[];marks.length=0
    this.bunches()
    if(this.selected&&(!this.ground||this.node.closest('[data-mode]')?.getAttribute('data-mode')!=='trace'||stops)){
      const a=this.selected
      marks.unshift({key:'focus'+a.id,location:c.xy(a),caption:display(a),active:true,hit:()=>this.hooks.area(a)})
    }
    if(stops){
      const focus=stops.focus
      for(const stop of stops.list.slice(0,40)){
        const p=c.xy(stop)
        if(stop.id===focus?.id||!c.contains(p))continue
        this.dots.push({...p,hit:()=>this.hooks.station(stop)})
      }
      for(const stop of stops.list.slice(0,9)){
        if(stop.id===focus?.id)continue
        marks.unshift({key:'s'+stop.id,location:c.xy(stop),caption:stop.name,stop,hit:()=>this.hooks.station(stop)})
      }
      if(focus)marks.unshift({key:'focus-stop',location:c.xy(focus),caption:focus.name,stop:focus,hit:()=>this.hooks.station(focus)})
    }
    if(this.location){
      const p=c.xy(this.location)
      g.fillStyle='#2b74db42';g.beginPath();g.arc(p.x,p.y,17,0,Math.PI*2);g.fill()
      g.fillStyle='#2b74db';g.strokeStyle='white';g.lineWidth=2;g.beginPath();g.arc(p.x,p.y,6,0,Math.PI*2);g.fill();g.stroke()
    }
    const scale=c.center.zoom<2?1.7:c.center.zoom<20?2.8:3.4
    g.fillStyle='#007971';g.strokeStyle='#f3fbff';g.lineWidth=.86
    g.beginPath()
    for(const a of this.dots){
      g.moveTo(a.x+scale,a.y);g.arc(a.x,a.y,scale,0,Math.PI*2)
    }
    g.fill();g.stroke()
    const small=c.width<595
    g.font=small?'650 11px -apple-system,sans-serif':'650 12px -apple-system,sans-serif'
    space.hold([0,c.height-28,c.width,28])
    const toolbar=lang==='es'||lang==='ar'?82:small?53:64
    space.hold([c.width-toolbar,Math.max(5,c.height*.5-166),toolbar,332])
    if(small&&c.height>=350)space.hold([0,0,c.width-60,47])
    const used=new Set<string>()
    for(const marker of marks){
      const {location:p,count,key,hit}=marker
      const caption=localize(marker.caption)
      if(!c.contains(p,0))continue
      const max=small?118:205
      const w=Math.min(max+(count?23:0),Math.max(52,Math.ceil(g.measureText(caption).width)+(count?(small?53:62)+fmt(count).length*8:46)))
      const h=small?30:34
      let rect:Bounds|undefined
      const attempts=[[-.5,-h-16],[-.5,16],[0,-h-6],[-1,-h-6],[0,6],[-1,6],
        [-.5,-h-52],[-.5,49],[-.5,-h-88],[-.5,85],[-1.3,-h-15],[-1.5,10],[.2,15]]
      for(const [dx,dy] of attempts){
        const t=p.y+dy, edge=Math.abs(t+h*.5-c.height*.5)<170+h*.5?toolbar+5:6
        const l=clamp(p.x+dx*w,6,c.width-edge-w)
        if(t<4||t>c.height-h-4)continue
        const b:Bounds=[l,t,w,h]
        if(!space.free(b))continue
        rect=b;break
      }
      if(!rect&&marker.active)rect=[clamp(p.x-w*.5,5,c.width-w-toolbar-6),clamp(p.y-h-12,6,c.height-29-h),w,h]
      if(!rect)continue
      const [x,y]=rect
      space.hold(rect)
      const tint=marker.active?'#d64d18':marker.stop?'#2356a4':'#046e69'
      g.strokeStyle='#fffffff2';g.lineWidth=2.5
      g.beginPath();g.moveTo(clamp(p.x,x+8,x+w-8),clamp(p.y,y+6,y+h-6));g.lineTo(p.x,p.y);g.stroke()
      g.fillStyle=tint;g.beginPath();g.arc(p.x,p.y,marker.active?6:4,0,2*Math.PI);g.fill();g.stroke()
      const btn=this.pinNodes.get(key)??document.createElement('button')
      const sig=caption+'/'+count+'/'+style(marker)
      if(btn.dataset.sig!==sig){
        const tag=marker.stop?(marker.stop.kind==='airport'?'flight':'train'):'mountain'
        btn.className='a-cluster '+style(marker)
        btn.innerHTML=icon(tag,small?14:16)+'<span>'+plain(caption)+'</span>'+(count?'<b>'+fmt(count)+'</b>':'')
        btn.title=caption+(count?' · '+count+' 座雪场':'')
        btn.dataset.sig=sig
      }
      btn.onclick=()=>{if(!this.moving)hit()}
      btn.style.cssText=`width:${w}px;height:${h}px;transform:translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
      if(!this.pinNodes.has(key)){this.pinNodes.set(key,btn);this.pins.append(btn)}
      used.add(key)
      if(used.size>=32)break
    }
    for(const [k,el] of this.pinNodes)if(!used.has(k)){el.remove();this.pinNodes.delete(k)}
  }
  private point(e:MouseEvent){
    const rect=this.canvas.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  private attach(){
    const {node,chart:c,pointers}=this
    this.ro=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(this.resize)
    this.ro?.observe(node)
    window.addEventListener('resize',this.resize)
    node.onwheel=e=>{
      e.preventDefault()
      this.zoom(Math.exp(clamp(-e.deltaY*.0023,-.82,.82)),this.point(e))
    }
    const span=()=>{
      const [a,b]=[...pointers.values()]
      return Math.hypot(b.x-a.x,b.y-a.y)||1
    }
    node.onpointerdown=e=>{
      if(e.button!==0||(e.target as HTMLElement).closest('a'))return
      const pos=this.point(e)
      if(!pointers.size){this.moving=false;this.start=pos}
      pointers.set(e.pointerId,pos)
      if(!(e.target as HTMLElement).closest('button'))node.setPointerCapture(e.pointerId)
      if(pointers.size===2){this.moving=true;this.distance=span()}
    }
    node.onpointermove=e=>{
      const prev=pointers.get(e.pointerId)
      if(!prev||!this.start)return
      const point=this.point(e)
      if(!this.moving&&Math.hypot(point.x-this.start.x,point.y-this.start.y)<4)return
      if(!this.moving&&!node.hasPointerCapture(e.pointerId))node.setPointerCapture(e.pointerId)
      this.moving=true
      if(pointers.size>1){
        const other=[...pointers].find(([id])=>id!==e.pointerId)![1]
        const center=(p:Point)=>({x:(p.x+other.x)*.5,y:(p.y+other.y)*.5})
        const anchor=c.geo(center(prev))
        pointers.set(e.pointerId,point)
        const distance=span()
        c.pin(anchor,center(point),c.center.zoom*distance/this.distance)
        this.distance=distance
      }else{
        c.pin(c.geo(prev),point)
        pointers.set(e.pointerId,point)
      }
      this.refresh()
    }
    const done=(e:PointerEvent)=>{
      if(!pointers.delete(e.pointerId)||this.moving||e.type!=='pointerup')return
      if((e.target as HTMLElement).closest('button,a'))return
      const pos=this.point(e)
      const line=this.ground?.hit(this.g,pos.x,pos.y)
      if(line){this.hooks.track(line);return}
      const nearby=this.dots.filter(v=>Math.abs(v.x-pos.x)<13&&Math.abs(v.y-pos.y)<13)
      if(nearby.length){
        nearby.sort((a,b)=>Math.hypot(a.x-pos.x,a.y-pos.y)-Math.hypot(b.x-pos.x,b.y-pos.y))
        nearby[0].hit();return
      }
      this.hooks.inspect(c.geo(pos))
    }
    node.onpointerup=node.onpointercancel=node.onlostpointercapture=done
    this.canvas.onkeydown=e=>{
      const p=c.center
      if(e.key==='+'||e.key==='=')this.zoom(1.8)
      else if(e.key==='-')this.zoom(.56)
      else if(e.key==='Home')this.world()
      else if(e.key.startsWith('Arrow')){
        const dx=e.key==='ArrowLeft'?-65:e.key==='ArrowRight'?65:0
        const dy=e.key==='ArrowDown'?-65:e.key==='ArrowUp'?65:0
        c.update({lon:wrap(p.lon+dx/c.sx),lat:p.lat+dy/c.sy,zoom:p.zoom})
        this.refresh()
      }else return
      e.preventDefault()
    }
  }
}
