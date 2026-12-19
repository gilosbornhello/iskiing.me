import { countryName, lang, localize, t } from '../i18n/core'
import { display, clamp, deg, featured, plain, project, unproject, wrap, type Area, type Geo } from './geo'
import { Sky, type Frame } from './sky'
import { icon } from './symbols'

type Point={x:number,y:number}
type Rect=Point&{w:number,h:number}
const near=(a:Rect,b:Rect)=>a.x<b.x+b.w+5&&b.x<a.x+a.w+5&&a.y<b.y+b.h+5&&b.y<a.y+a.h+5
const short:Record<string,string>={whistler:'惠斯勒',niseko:'二世古',hemu:'禾木',yabuli:'亚布力',hakuba:'白马谷',rosa:'罗莎庄园','trois-vallees':'三峡谷',changbaishan:'长白山'}
const priority=['niseko','beidahu','hemu','rosa','are','whistler','cardrona','yongpyong','zao','zermatt','dolomiti','valle-nevado','afriski','banff','perisher','gudauri','catedral','park-city','levi','vail','xiling','yabuli','qianhai','nanshan','koktokay']
export function stars(canvas:HTMLCanvasElement){
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  let seed=916
  const sample=()=>((seed=1664525*seed+1013904223>>>0)/4294967296)
  const w=canvas.width=1900,h=canvas.height=1040
  for(let i=0;i<4200;i++){
    const x=w*sample(),y=h*sample()
    const r=.3+1.4*sample()**5
    ctx.fillStyle=i%13===0?'#ffc8ae':'#cde0ff'
    ctx.globalAlpha=.1+.8*sample()**3
    if(r>1.33){
      ctx.shadowColor='#97ceff';ctx.shadowBlur=7
      ctx.globalAlpha=.4+.55*sample()
    }
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
    ctx.shadowBlur=0
  }
  ctx.globalAlpha=1
}

export class Orbit {
  private frame:Frame
  private sky:Sky
  private host:HTMLElement
  private root:HTMLElement
  private field:HTMLElement
  private spots:{area:Area,button:HTMLButtonElement,width:number}[]=[]
  private pin:HTMLButtonElement
  private focus:Area
  private resizeObserver?:ResizeObserver
  private stamp=0
  private raf=0
  private start=0
  private angle=0
  private turning=false
  private manuallyMoved=false
  private stopRotate=false
  private drag=new Map<number,Point>()
  private moved=0
  private span=0
  private zoom=1
  private night=false
  private hidden=false
  private dirty=true
  private paused=false
  private off=false
  private flight?:{from:Geo,to:Geo,begin:number,duration:number,scale:number}
  private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  private onPick:(a:Area)=>void
  private enter:()=>void
  private explore:(p:Geo)=>void
  constructor(host:HTMLElement,area:Area,pick:(a:Area)=>void,enter:()=>void,explore:(p:Geo)=>void){
    this.host=host
    this.focus=area
    this.onPick=pick
    this.enter=enter
    this.explore=explore
    this.root=host.querySelector('.orbits')!
    this.field=host.querySelector('.o-target')!
    this.pin=host.querySelector<HTMLButtonElement>('.o-pin')!
    this.paused=this.reduced
    this.frame={lat:0,lon:0,width:0,height:0,cx:0,cy:0,r:1,drift:0,evening:0}
    this.sky=new Sky(host.querySelector<HTMLCanvasElement>('.o-earth')!,this.wake)
    stars(host.querySelector<HTMLCanvasElement>('.o-stars')!)
    for(const key of priority){
      const a=featured.find(p=>p.id===key)
      if(!a)continue
      const button=document.createElement('button')
      button.className='o-minor'
      button.type='button'
      button.setAttribute('aria-label',t('{short}，飞往{name}',{short:localize(short[key]||display(a)),name:display(a)}))
      button.innerHTML='<b></b><span>'+plain(localize(short[key]||display(a)))+'</span>'
      button.addEventListener('click',()=>this.onPick(a))
      this.root.append(button)
      this.spots.push({button,area:a,width:button.lastElementChild!.clientWidth||58})
    }
    this.updateText()
    this.attach()
    this.resize()
    Object.assign(this.frame,this.target())
    this.paint()
    this.wake()
  }
  get ready(){return this.sky.ready}
  get stopped(){return this.paused}
  get movedAway(){return this.manuallyMoved}
  get _night(){return this.night}
  private target(){
    const f=this.frame,small=this.handset
    const y=small?f.height*.617:f.height*.507
    return {lat:clamp(this.focus.lat-Math.asin(clamp((f.cy-y)/Math.max(1,f.r),-.69,.70))/deg,-84,84),lon:wrap(this.focus.lon+(small?-1.75:3))}
  }
  private get handset(){return this.frame.width<=760}
  private resize=()=>{
    const f=this.frame
    const {clientWidth:w,clientHeight:h}=this.host
    if(!w||!h)return
    f.width=w;f.height=h
    f.r=this.handset?Math.max(w*.632,h*.43):Math.min(w*.37,h*.85)
    f.cx=w*(this.handset?.5:.718)
    f.cy=(this.handset?Math.min(h*.34,202):Math.max(h*.135,77))+f.r
    if(!this.manuallyMoved&&!this.flight)Object.assign(f,this.target())
    this.wake()
  }
  private updateText(){
    const a=this.focus
    this.pin.innerHTML=`<span class="o-cross"><i></i></span>
      <span class="o-label"><span><strong>${plain(display(a))}</strong>
        <small>${plain(countryName(a.code,a.country))} · ${t('{n} 条雪道',{n:a.runs.toLocaleString('en-US')})}</small></span>${icon('next',16)}</span>`
    this.pin.title=t('进入{name}三维地图',{name:display(a)})
  }
  private paint(){
    const f={...this.frame,r:this.frame.r*this.zoom}
    this.sky.show(f)
    const screen=(a:Area)=>{
      const v=project(f,a)
      return {x:f.cx+v.x*f.r,y:f.cy-v.y*f.r,z:v.z}
    }
    const small=this.handset,p=screen(this.focus)
    const safeX=small?8:Math.max(18,f.width*.402)
    const top=small?f.height*.316:88
    const bottom=f.height-(small?115:42)
    const right=f.width-(small?8:40)
    const busy:Rect[]=small?[{x:.04*f.width,y:f.height*.37,w:35,h:35}]:[{x:f.width*.94-112,y:f.height*.92-45,w:112,h:56}]
    const at=(el:HTMLElement,x:number,y:number)=>{
      el.style.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
    }
    this.pin.hidden=p.z<=.08||p.y<top+8||p.y>bottom||p.x<safeX+12||p.x>right-10
    if(this.host.dataset.offplanet!==String(this.pin.hidden)){
      this.host.dataset.offplanet=String(this.pin.hidden)
    }
    if(!this.pin.hidden){
      const w=small?(f.width<=348?131:138):f.width<=1020?160:181,h=small?(lang==='zh'?52:66):68
      const east=p.x-w-24<safeX&&p.x+w+24<=right
      const offset=clamp(east?p.x+24:p.x-w-24,safeX,right-w)
      this.pin.style.setProperty('--label-x',(offset-(east?p.x+24:p.x-w-24)).toFixed(1)+'px')
      const below=p.y-h-10<top
      this.pin.classList.toggle('east',east)
      this.pin.classList.toggle('below',below)
      at(this.pin,p.x,p.y)
      busy.push({x:p.x-18,y:p.y-18,w:36,h:36},{x:offset,y:below?p.y+8:p.y-h-10,w,h})
    }
    for(const node of this.spots){
      const {area,button,width:w}=node
      const spot=screen(area)
      if(spot.z<.12||area.id===this.focus.id||spot.x<safeX+7||spot.x>right-4||spot.y<top+4||spot.y>bottom){
        button.hidden=true;continue
      }
      const point={x:spot.x-6,y:spot.y-6,w:12,h:12}
      if(busy.some(a=>near(point,a))){button.hidden=true;continue}
      button.hidden=false
      at(button,spot.x,spot.y)
      const h=small?23:26
      const options=[[0,-h-13],[0,14],[w*.5+14,-h*.5],[-w*.5-14,-h*.5]]
      const text=button.lastElementChild as HTMLElement
      text.hidden=true
      if(busy.length<=(small?10:18)){
        for(const [dx,dy] of options){
          const block={x:spot.x+dx-w*.5,y:spot.y+dy,w,h}
          if(block.x<safeX||block.x+w>right||block.y<top||block.y+h>bottom||busy.some(a=>near(block,a)))continue
          text.hidden=false
          at(text,dx-w*.5,dy)
          busy.push(block)
          break
        }
      }
      busy.push(point)
    }
    this.dirty=false
  }
  private tick=(time:number)=>{
    this.raf=0
    if(this.hidden||this.off||document.hidden)return
    const dt=Math.min(.065,(time-this.stamp)*.001)
    const limit=this.sky.fallback?90:this.drag.size||this.flight?14:32
    if(!this.dirty&&time-this.stamp<limit){this.wakeLoop();return}
    this.stamp=time
    const f=this.frame
    if(this.flight){
      const {from,to,begin,duration,scale}=this.flight
      const t=clamp((time-begin)/duration,0,1)
      const k=t*t*(3-2*t)
      f.lon=wrap(from.lon+wrap(to.lon-from.lon)*k)
      f.lat=from.lat+(to.lat-from.lat)*k
      const step=Math.min(1,Math.hypot(to.lat-from.lat,wrap(to.lon-from.lon))/62)
      this.zoom=scale+(1-scale)*k-.17*step*Math.sin(k*Math.PI)
      if(t>=1){this.flight=undefined;this.updateText();this.angle=0}
    }else if(!this.paused&&!this.drag.size&&!this.stopRotate&&!this.reduced){
      const prev=this.angle
      this.angle+=dt*.124
      f.lon=wrap(f.lon+(Math.sin(this.angle)-Math.sin(prev))*5.8)
    }
    if(!this.paused)f.drift=(f.drift+dt*.00036)%1
    f.evening+=(Number(this.night)-f.evening)*(this.reduced?1:Math.min(dt*5,1))
    this.paint()
    if(this.flight||(!this.paused&&!this.sky.fallback)||Math.abs(Number(this.night)-f.evening)>.01)this.wakeLoop()
  }
  private wakeLoop(){
    if(!this.raf&&!this.hidden&&!this.off&&!document.hidden)this.raf=requestAnimationFrame(this.tick)
  }
  private wake=()=>{this.dirty=true;this.wakeLoop()}
  private visibility=()=>{this.sky.suspend(document.hidden||this.hidden);if(!document.hidden)this.wake()}
  switchPause(){this.paused=!this.paused;this.wake();return this.paused}
  switchNight(){this.night=!this.night;this.wake();return this.night}
  private zoomTo(v:number){
    this.flight=undefined
    this.zoom=clamp(v,.78,2.8)
    this.manuallyMoved=true
    this.wake()
  }
  center(area:Area,animate=true){
    this.focus=area
    this.updateText()
    this.stopRotate=this.manuallyMoved=false
    const target=this.target()
    const from={lat:this.frame.lat,lon:this.frame.lon}
    if(animate&&!this.reduced){
      const arc=Math.hypot(wrap(target.lon-from.lon),target.lat-from.lat)
      this.flight={from,to:target,begin:performance.now(),duration:clamp(420+arc*6,420,1350),scale:this.zoom}
    }else{Object.assign(this.frame,target);this.zoom=1;this.flight=undefined}
    this.wake()
  }
  suspend(yes:boolean){
    this.hidden=yes
    this.sky.suspend(yes)
    if(yes){cancelAnimationFrame(this.raf);this.raf=0}
    else{this.resize();this.wake()}
  }
  private position(e:MouseEvent){
    const rect=this.host.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  private onSphere(pos:Point){
    const f=this.frame
    return unproject(f,(pos.x-f.cx)/(f.r*this.zoom),(f.cy-pos.y)/(f.r*this.zoom))
  }
  private distance(){
    const [a,b]=[...this.drag.values()]
    return Math.hypot(a.x-b.x,a.y-b.y)||1
  }
  private attach(){
    const host=this.field
    this.pin.addEventListener('click',()=>this.enter())
    this.resizeObserver=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(this.resize)
    this.resizeObserver?.observe(this.host)
    window.addEventListener('resize',this.resize)
    document.addEventListener('visibilitychange',this.visibility)
    window.addEventListener('pageshow',this.visibility)
    host.addEventListener('pointerdown',e=>{
      if(e.button!==0)return
      const p=this.position(e)
      if(!this.drag.size){
        this.moved=0;this.start=performance.now();this.turning=false
      }
      this.drag.set(e.pointerId,p)
      host.setPointerCapture(e.pointerId)
      if(this.drag.size===2){this.span=this.distance();this.turning=true}
    })
    host.addEventListener('pointermove',e=>{
      const before=this.drag.get(e.pointerId)
      if(!before)return
      const p=this.position(e)
      this.drag.set(e.pointerId,p)
      if(this.drag.size>=2){
        const r=this.distance()
        this.zoomTo(this.zoom*r/(this.span||r))
        this.span=r
        return
      }
      const dx=p.x-before.x,dy=p.y-before.y
      this.moved+=Math.hypot(dx,dy)
      if(this.moved<4)return
      const f=this.frame
      this.flight=undefined
      const k=1.1/(deg*f.r*this.zoom)
      f.lon=wrap(f.lon-dx*k/Math.max(.42,Math.cos(f.lat*deg)))
      f.lat=clamp(f.lat+dy*k,-84,84)
      this.stopRotate=this.turning=this.manuallyMoved=true
      this.wake()
    })
    const done=(e:PointerEvent)=>{
      if(!this.drag.delete(e.pointerId))return
      if(e.type!=='pointerup'||this.turning||performance.now()-this.start>520)return
      const pick=this.onSphere(this.position(e))
      if(pick)this.explore(pick)
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)host.addEventListener(name,done)
    host.addEventListener('wheel',e=>{
      if(this.handset&&!e.ctrlKey)return
      if(!this.onSphere(this.position(e)))return
      e.preventDefault()
      this.zoomTo(this.zoom*Math.exp(-e.deltaY*.0016))
    },{passive:false})
    host.addEventListener('keydown',e=>{
      const f=this.frame
      if(e.key==='Enter'||e.key===' '){e.preventDefault();this.explore(f);return}
      if(e.key==='+'||e.key==='-')this.zoomTo(this.zoom*(e.key==='+'?1.25:.8))
      else if(e.key==='Home')this.center(this.focus)
      else if(e.key.startsWith('Arrow')){
        this.stopRotate=this.manuallyMoved=true
        f.lon=wrap(f.lon+(e.key==='ArrowRight'?6:e.key==='ArrowLeft'?-6:0))
        f.lat=clamp(f.lat+(e.key==='ArrowUp'?6:e.key==='ArrowDown'?-6:0),-84,84)
      }else return
      e.preventDefault()
      this.wake()
    })
  }
  destroy(){
    this.off=true
    this.resizeObserver?.disconnect()
    cancelAnimationFrame(this.raf)
    this.sky.destroy()
    window.removeEventListener('resize',this.resize)
    document.removeEventListener('visibilitychange',this.visibility)
    window.removeEventListener('pageshow',this.visibility)
  }
}
