import { localize } from '../i18n/core'
import { fetchBytes, unpack } from '../global/catalog'
import { clamp, wrap } from './geo'
import { gridStep, type Chart, type LabelSpace, type Bounds } from './chart'
import day from './media/day.webp'
import dayFull from './media/day-hd.webp'

type City=[number,number,string,number]
type Line={coords:number[],west:number,south:number,east:number,north:number}
function decode(rows:number[][]){
  const lines:Line[]=[]
  for(const row of rows){
    let x=0,y=0,west=180,east=-180,south=90,north=-90
    for(let i=0;i<row.length;i+=2){
      x+=row[i];y+=row[i+1]
      const a=row[i]=x/1000,b=row[i+1]=y/1000
      west=Math.min(west,a);east=Math.max(east,a)
      north=Math.max(north,b);south=Math.min(south,b)
    }
    lines.push({coords:row,west,east,north,south})
  }
  return lines
}
let places:Promise<City[]>|undefined,outlines:Promise<Line[][]>|undefined,provinces:Promise<Line[]>|undefined
export class Reference{
  private towns:City[]=[]
  private lines:Line[][]=[]
  private states:Line[]=[]
  private raster?:HTMLImageElement
  private refresh:()=>void
  private queued=new Set<string>()
  satellite=false
  names=true
  borders=false
  readonly ready:Promise<void>
  constructor(wake:()=>void){
    this.refresh=wake
    this.ready=new Promise<void>(done=>this.image(day,done))
  }
  private image(source:string,done?:()=>void){
    if(this.queued.has(source))return
    this.queued.add(source)
    const img=new Image()
    img.decoding='async'
    img.fetchPriority=done?'high':'low'
    img.onload=()=>{
      if(!this.raster||img.naturalWidth>this.raster.naturalWidth){this.raster=img;this.refresh()}
      done?.()
    }
    img.onerror=()=>{this.queued.delete(source);done?.()}
    img.src=source
  }
  private task<T>(key:string,source:()=>Promise<T>,apply:(t:T)=>void){
    if(this.queued.has(key))return
    this.queued.add(key)
    source().then(value=>{apply(value);this.refresh()}).catch(()=>{
      this.queued.delete(key)
      if(key==='places'){places=undefined;this.names=false}
      else {if(key==='outline')outlines=undefined;else provinces=undefined;this.borders=false}
    })
  }
  private strokes(g:CanvasRenderingContext2D,chart:Chart,layer:Line[],style:string,size:number,dash:number[]){
    const east=chart.width*.5/chart.sx,north=chart.height*.5/chart.sy,{lon,lat}=chart.center
    g.beginPath()
    for(const {coords,west:s,south:w,east:e,north:n} of layer){
      if(w>lat+north||n<lat-north||Math.abs(wrap((s+e)*.5-lon))>(e-s)*.5+east)continue
      let last=-1e10
      for(let i=0;i<coords.length;i+=2){
        const a=chart.point(coords[i],coords[i+1])
        if(Math.abs(a.x-last)>chart.sx*180)g.moveTo(a.x,a.y)
        else g.lineTo(a.x,a.y)
        last=a.x
      }
    }
    g.lineWidth=size;g.setLineDash(dash);g.strokeStyle=style;g.stroke();g.setLineDash([])
  }
  background(g:CanvasRenderingContext2D,chart:Chart){
    const {width:w,height:h,sx,sy,center:{zoom,lat,lon}}=chart
    const {satellite:sat}=this
    const net=(navigator as Navigator&{connection?:{saveData?:boolean,effectiveType?:string}}).connection
    if(sat||zoom>1.6&&zoom<256&&!net?.saveData&&!net?.effectiveType?.includes('2g'))this.image(dayFull)
    if(this.borders){
      this.task('outline',()=>outlines??=fetchBytes('/planet/outline.bin').then(unpack<number[][][]>).then(sets=>sets.map(decode)),t=>this.lines=t)
      if(zoom>6)this.task('states',()=>provinces??=fetchBytes('/planet/states.bin').then(unpack<number[][]>).then(decode),t=>this.states=t)
    }
    if(this.names&&zoom>=2.4)this.task('places',()=>places??=fetchBytes('/planet/places.bin').then(unpack<City[]>),t=>this.towns=t)
    const light=clamp((Math.log2(zoom)-4)/6,0,1)
    const x=w*.5-(180+lon)*sx,y=h*.5+(lat-90)*sy,bw=360*sx,bh=180*sy
    g.save()
    const sky=g.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,sat?'#183752':'#b7d6e5')
    sky.addColorStop(.5,sat?'#1a4157':'#c8e4f0')
    sky.addColorStop(1,sat?'#09263b':'#aecfde')
    g.fillStyle=sky;g.fillRect(0,0,w,h)
    if(this.raster){
      g.globalAlpha=sat?1-.34*light:.95-.84*light
      const base=zoom<=1.02?[x]:[x-bw,x,x+bw]
      for(const dx of base)if(dx<w&&dx+bw>0){
        const img=this.raster
        // Crop source for devices that reject very large destination extents.
        const l=Math.max(0,-dx/bw),t=Math.max(0,-y/bh)
        const a=Math.min(1,(w-dx)/bw)-l,b=Math.min(1,(h-y)/bh)-t
        if(a<=0||b<=0)continue
        g.drawImage(img,l*img.width,t*img.height,a*img.width,b*img.height,dx+l*bw,y+t*bh,a*bw,b*bh)
        if(!sat){
          g.globalCompositeOperation='screen'
          g.fillStyle='#2987a8a8'
          g.fillRect(dx+l*bw,y+t*bh,a*bw,b*bh)
          g.globalCompositeOperation='source-over'
        }
      }
      g.globalAlpha=1
    }
    const step=gridStep(Math.min(32,58/sx))
    const y0=lat-h*.5/sy,y1=lat+h*.5/sy,x0=lon-w*.5/sx,x1=lon+w*.5/sx
    g.beginPath()
    for(let i=Math.ceil(x0/step);i<=x1/step;i++){
      const dx=w*.5+(i*step-lon)*sx
      g.moveTo(dx,0);g.lineTo(dx,h)
    }
    for(let i=Math.ceil(y0/step);i<=y1/step;i++){
      const dy=h*.5+(lat-i*step)*sy
      g.moveTo(0,dy);g.lineTo(w,dy)
    }
    g.strokeStyle=sat||zoom<=11?'#e4f8ff30':'#174b6c20';g.lineWidth=.75;g.stroke()
    if(this.borders&&this.lines.length&&chart.kmPerPixel>.68){
      const pale=sat||zoom<12
      this.strokes(g,chart,this.lines[0],pale?'#f6fcff9c':'#22739599',1,[])
      this.strokes(g,chart,this.lines[1],pale?'#ffffffd6':'#385975ba',1.25,[6,3])
      if(zoom>6)this.strokes(g,chart,this.states,pale?'#ffffffe6':'#355e8282',.95,[2,3])
    }
    g.restore()
  }
  cities(g:CanvasRenderingContext2D,chart:Chart,space:LabelSpace){
    if(!this.names||chart.center.zoom<2.4)return
    const limit=Math.log2(chart.center.zoom)*1.8
    g.save();g.font='600 12px -apple-system, sans-serif';g.textBaseline='middle'
    const dark=this.satellite||chart.center.zoom<12
    g.fillStyle=dark?'#f7fbff':'#345773'
    g.lineWidth=3;g.lineJoin='round';g.strokeStyle=dark?'#0b274587':'#e8f8ffba'
    for(const [lon,lat,label,rank] of this.towns){
      if(rank>limit)break
      const a=chart.point(lon,lat)
      if(!chart.contains(a,-10))continue
      const name=localize(label)
      const w=g.measureText(name).width
      const b:Bounds=[a.x-4,a.y-8,w+12,16]
      if(!space.free(b)||a.x+w+10>chart.width)continue
      space.hold(b)
      g.beginPath();g.arc(a.x,a.y,2.1,0,Math.PI*2);g.fill()
      g.strokeText(name,a.x+6,a.y+.5);g.fillText(name,a.x+6,a.y+.5)
    }
    g.restore()
  }
}
