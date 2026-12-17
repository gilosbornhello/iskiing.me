import { readRopes, readSlopes, type GridRecord, type SiteData } from '../global/payload'
import type { Chart } from './chart'
import type { Geo } from './geo'
import { clamp } from './geo'

export const palette={easy:'#008b71',intermediate:'#2167dc',advanced:'#253853',unknown:'#8a55a7',lift:'#b25810'}
type Colour=keyof typeof palette

/** Decode the same north/east elevation residuals as the 3D renderer. Use a
 * shaded relief with soft edges rather than pulling an external basemap. */
function relief([step,,precision,rows,cols,r,density=1]:GridRecord){
  const pitch=Math.round(step*density)/density
  const alt=new Float32Array(rows*cols)
  let lo=1e6,hi=-1e6
  for(let i=0;i<rows;i++){
    let sum=0
    for(let j=0;j<cols;j++){
      const k=i*cols+j
      sum+=r[k]
      const v=alt[k]=sum/precision+(i?alt[k-cols]:0)
      if(v<lo)lo=v
      if(v>hi)hi=v
    }
  }
  const canvas=document.createElement('canvas')
  canvas.width=cols;canvas.height=rows
  const ctx=canvas.getContext('2d')!
  const map=ctx.createImageData(cols,rows)
  for(let i=1;i<rows-1;i++)for(let j=1;j<cols-1;j++){
    const k=i*cols+j
    const shade=clamp(.51+(alt[k+1]-alt[k-1]+alt[k-cols]-alt[k+cols])*.48/pitch,0,1)
    const u=clamp((alt[k]-lo)/Math.max(20,hi-lo),0,1)
    const tint=shade*.68+u*.32
    const id=((rows-1-i)*cols+j)*4
    map.data[id]=89+196*tint
    map.data[id+1]=130+149*tint
    map.data[id+2]=168+108*tint
    map.data[id+3]=255*clamp(Math.min(i/(rows-1),1-i/(rows-1),j/(cols-1),1-j/(cols-1))*6,0,1)
  }
  ctx.putImageData(map,0,0)
  return {canvas,width:(cols-1)*pitch,height:(rows-1)*pitch}
}
export interface SkiLine{key:string;name:string;kind:Colour;length:number;points:Geo[]}
export class Ground{
  readonly sections:SkiLine[]=[]
  private mats:ReturnType<typeof relief>[]=[]
  private data:SiteData
  private screen:Map<SkiLine,Path2D>=new Map()
  readonly corners:Geo[]=[]
  constructor(data:SiteData){
    this.data=data
    if(data.area.dem)this.mats=[relief(data.far),relief(data.near)]
    const [lon,lat]=data.origin,[north,east]=data.metres
    let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
    for(const [group,lift] of [[readSlopes(data),false],[readRopes(data),true]] as const){
      for(const path of group){
        const kind=lift?'lift':path.kind==='novice'||path.kind==='easy'?'easy':
          path.kind==='intermediate'?'intermediate':path.kind==='unknown'?'unknown':'advanced'
        const points=path.points.map(([x,,z])=>{
          const p={lat:lat+x/north,lon:lon+z/east}
          left=Math.min(left,p.lon);bottom=Math.min(bottom,p.lat);top=Math.max(top,p.lat);right=Math.max(right,p.lon)
          return p
        })
        this.sections.push({key:path.id,name:path.name,length:path.length,kind,points})
      }
    }
    this.corners.push({lat:top,lon:left},{lat:bottom,lon:right})
  }
  hit(g:CanvasRenderingContext2D,x:number,y:number):SkiLine|undefined{
    g.save()
    g.resetTransform()
    for(const w of [5,15,27]){
      g.lineWidth=w
      for(const [line,path] of this.screen){
        if(g.isPointInStroke(path,x,y)){g.restore();return line}
      }
    }
    g.restore()
  }
  paint(chart:Chart,g:CanvasRenderingContext2D,active:string){
    const [lon,lat]=this.data.origin,[north,east]=this.data.metres
    const center=chart.xy({lon,lat})
    this.screen.clear()
    if(chart.kmPerPixel>1.4)return
    g.save()
    const opacity=clamp((1.4-chart.kmPerPixel)/1.13,0,1)
    g.globalAlpha=opacity
    for(const m of this.mats){
      const w=m.width/east*chart.sx,h=m.height/north*chart.sy
      g.drawImage(m.canvas,center.x-w/2,center.y-h/2,w,h)
    }
    const width=clamp(2.15-chart.kmPerPixel*10,.9,2.15)
    g.lineCap='round';g.lineJoin='round'
    let highlighted:SkiLine|undefined
    for(const line of this.sections){
      const path=new Path2D()
      let first=true
      for(const point of line.points){
        const {x,y}=chart.xy(point)
        if(first){path.moveTo(x,y);first=false}
        else path.lineTo(x,y)
      }
      this.screen.set(line,path)
      if(active===line.key)highlighted=line
    }
    g.lineWidth=width+1.9
    g.strokeStyle='rgba(255,255,255,.8)'
    for(const path of this.screen.values())g.stroke(path)
    g.lineWidth=width
    for(const [line,path] of this.screen){
      g.strokeStyle=palette[line.kind]
      if(line.kind==='lift')g.setLineDash([3,5])
      g.stroke(path)
    }
    if(highlighted){
      const path=this.screen.get(highlighted)!
      g.setLineDash([])
      g.strokeStyle='#fff';g.lineWidth=7;g.stroke(path)
      g.strokeStyle=palette[highlighted.kind];g.lineWidth=4;g.stroke(path)
      for(const point of [highlighted.points[0],highlighted.points.at(-1)!]){
        const p=chart.xy(point)
        g.beginPath();g.arc(p.x,p.y,5,0,2*Math.PI);g.fillStyle='white';g.lineWidth=2.5;g.fill();g.stroke()
      }
    }
    g.restore()
  }
}
