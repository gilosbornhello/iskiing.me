import { clamp, deg, wrap, type Geo } from './geo'
import { box } from './regions'

export type Point={x:number,y:number}
export type ChartState=Geo&{zoom:number}
export const initialChart=():ChartState=>({lon:0,lat:8,zoom:1})
export const topZoom=84000
/** Longitude wraps at the date line. At high zoom use local metre aspect for
 * cross-country distances. North is always up, even in the southern hemisphere. */
export class Chart{
  width=600
  height=400
  center=initialChart()
  sx=1
  sy=1
  get kmPerPixel(){return 111.196/this.sy}
  get base(){return Math.max(.66,Math.min(this.width/362,this.height/162))}
  update(p:ChartState){
    const zoom=clamp(p.zoom,1,topZoom)
    const lat=clamp(p.lat,-86,86)
    this.center={lon:wrap(p.lon),lat,zoom}
    const small=clamp((this.height/this.width)*1.3,1,1.63)
    const local=1/Math.max(.12,Math.cos(lat*deg))
    this.sx=this.base*zoom
    this.sy=this.sx*(small+(local-small)*clamp((zoom-1)/5,0,1))
  }
  xy(pos:Geo):Point{return this.point(pos.lon,pos.lat)}
  point(lon:number,lat:number):Point{
    return {x:this.width*.5+wrap(lon-this.center.lon)*this.sx,y:this.height*.5+(this.center.lat-lat)*this.sy}
  }
  geo({x,y}:Point):Geo{
    return {lon:wrap(this.center.lon+(x-this.width*.5)/this.sx),lat:clamp(this.center.lat-(y-this.height*.5)/this.sy,-89,89)}
  }
  pin(a:Geo,p:Point,zoom=this.center.zoom){
    const lon=a.lon-(p.x-this.width*.5)/(this.base*clamp(zoom,1,topZoom))
    // Estimate latitude twice to account for a changing longitude scale.
    for(let i=0;i<3;i++)this.update({zoom,lon,lat:a.lat+(p.y-this.height*.5)/this.sy})
  }
  fit(areas:Geo[],minimum=4,margin=.72){
    const b=box(areas)
    const cos=Math.max(.12,Math.cos(b.lat*deg))
    const x=Math.max(minimum/(111.196*cos),b.width)
    const y=Math.max(minimum/111.196,b.height)
    const zoom=margin/this.base*Math.min(this.width/x,this.height*cos/y)
    this.update({lat:b.lat,lon:b.lon,zoom})
  }
  contains(p:Point,pad=0){
    return p.x>=-pad&&p.x<=this.width+pad&&p.y>=-pad&&p.y<=this.height+pad
  }
}

export function gridStep(target:number){
  const power=Math.pow(10,Math.floor(Math.log10(target)))
  return power*([1,2,5,10].find(x=>x>=target/power)??10)
}

export type Bounds=[number,number,number,number]
export class LabelSpace{
  private bounds:Bounds[]=[]
  reset(){this.bounds.length=0}
  hold(b:Bounds){this.bounds.push(b)}
  free([x,y,w,h]:Bounds){
    return !this.bounds.some(([u,v,a,b])=>x+w+4>u&&u+a+4>x&&y+h+4>v&&v+b+4>y)
  }
}
