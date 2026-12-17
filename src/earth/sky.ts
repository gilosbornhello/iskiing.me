import type { Geo } from './geo'
import { clamp, deg, unproject } from './geo'
import shader from './orbit.frag?raw'
import day from './media/day.webp'
import cloud from './media/cloud.webp'
import night from './media/night.webp'
import dayHD from './media/day-hd.webp'
import cloudHD from './media/cloud-hd.webp'
import nightHD from './media/night-hd.webp'
import dayPhone from './media/day-hd-mobile.webp'
import cloudPhone from './media/cloud-hd-mobile.webp'
import nightPhone from './media/night-hd-mobile.webp'

export interface Frame extends Geo {
  width:number;height:number;cx:number;cy:number;r:number;drift:number;evening:number
}
interface Painter{
  paint(frame:Frame):void
  texture(i:number,image:HTMLImageElement):void
  destroy():void
}
const source=[day,cloud,night]
const hires=[dayHD,cloudHD,nightHD]
const compact=[dayPhone,cloudPhone,nightPhone]
function read(src:string,later=false){
  const img=new Image()
  img.decoding='async'
  if(later)img.fetchPriority='low'
  img.src=src
  return img.decode().then(()=>img)
}
let low:Promise<HTMLImageElement>[]|undefined
const vert=`#version 300 es
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`

function gpu(canvas:HTMLCanvasElement):Painter|undefined {
  const g=canvas.getContext('webgl2',{depth:false,stencil:false,antialias:false,alpha:true,premultipliedAlpha:true,powerPreference:'low-power'})
  if(!g)return
  const program=g.createProgram()!
  for(const [code,kind] of [[vert,g.VERTEX_SHADER],[shader,g.FRAGMENT_SHADER]] as const){
    const s=g.createShader(kind)!
    g.shaderSource(s,code)
    g.compileShader(s)
    g.attachShader(program,s)
    g.deleteShader(s)
  }
  g.linkProgram(program)
  if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program)??'地球着色失败')
  g.useProgram(program)
  const uniforms=['resolution','center','radius','angles','drift','nightAmount'].map(k=>g.getUniformLocation(program,k))
  const textures=['earth','vapour','lamps'].map((key,i)=>{
    const tex=g.createTexture()!
    g.activeTexture(g.TEXTURE0+i)
    g.bindTexture(g.TEXTURE_2D,tex)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(i?[0,0,0,255]:[21,64,118,255]))
    g.uniform1i(g.getUniformLocation(program,key),i)
    return tex
  })
  const cap=Number(g.getParameter(g.MAX_TEXTURE_SIZE))
  return {
    texture(i,image){
      if(image.width>cap)return
      g.activeTexture(g.TEXTURE0+i)
      g.bindTexture(g.TEXTURE_2D,textures[i])
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image)
      g.generateMipmap(g.TEXTURE_2D)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
    },
    paint(f){
      const ratio=Math.min(devicePixelRatio,2,Math.sqrt(2600000/(f.width*f.height)))
      const w=Math.round(f.width*ratio),h=Math.round(f.height*ratio)
      if(canvas.width!==w||canvas.height!==h){
        canvas.width=w;canvas.height=h
        g.viewport(0,0,w,h)
      }
      g.uniform2f(uniforms[0],w,h)
      g.uniform2f(uniforms[1],f.cx*ratio,f.cy*ratio)
      g.uniform1f(uniforms[2],f.r*ratio)
      g.uniform2f(uniforms[3],f.lon*deg,f.lat*deg)
      g.uniform1f(uniforms[4],f.drift)
      g.uniform1f(uniforms[5],f.evening)
      g.drawArrays(g.TRIANGLES,0,3)
    },
    destroy(){
      for(const t of textures)g.deleteTexture(t)
      g.deleteProgram(program)
    }
  }
}

/** A real, rotatable orthographic globe for webviews without GPU access. */
function software(canvas:HTMLCanvasElement):Painter{
  const g=canvas.getContext('2d')!
  const tmp=document.createElement('canvas')
  tmp.width=640;tmp.height=320
  const raster=tmp.getContext('2d',{willReadFrequently:true})!
  const data:Uint8ClampedArray[]=[]
  const sphere=document.createElement('canvas')
  sphere.width=sphere.height=416
  const paint=sphere.getContext('2d')!
  const pixels=paint.createImageData(416,416)
  let previous=''
  return {
    texture(i,image){
      raster.drawImage(image,0,0,640,320)
      data[i]=raster.getImageData(0,0,640,320).data
      previous=''
    },
    paint(f){
      const angle=[f.lat.toFixed(1),f.lon.toFixed(1),f.evening.toFixed(2)].join('/')
      if(data[0]&&angle!==previous){
        previous=angle
        for(let row=0;row<416;row++)for(let col=0;col<416;col++){
          const x=(col-207.5)/208,y=(207.5-row)/208
          const pos=unproject(f,x,y)
          if(!pos)continue
          const to=(416*row+col)*4
          const idx=(clamp(Math.floor((90-pos.lat)/180*320),0,319)*640+Math.floor((180+pos.lon)/360*640)%640)*4
          const lit=clamp(.68+.87*(y-x)-f.evening*.75,.06,1.12)
          const cloud=(data[1]?.[idx]??0)*.43
          for(let k=0;k<3;k++)pixels.data[to+k]=(data[0][idx+k]*.85+cloud+10+k*14)*lit+
            (.95-Math.min(lit,.95))*(data[2]?.[idx+k]??0)+Math.pow(x*x+y*y,7)*(32+25*k)
          pixels.data[to+3]=255
        }
        paint.putImageData(pixels,0,0)
      }
      canvas.width=f.width;canvas.height=f.height
      g.shadowColor='#51bfff';g.shadowBlur=38
      g.drawImage(sphere,f.cx-f.r,f.cy-f.r,f.r*2,f.r*2)
    },destroy(){data.length=0}
  }
}

export class Sky {
  ready:Promise<void>=Promise.resolve()
  private engine!:Painter
  private gone=false
  private versions=0
  private paused=false
  private inactive=false
  private resume? :()=>void
  fallback=false
  canvas:HTMLCanvasElement
  private redraw:()=>void
  constructor(canvas:HTMLCanvasElement,onReady:()=>void){
    this.canvas=canvas
    this.redraw=onReady
    this.build()
  }
  private build(){
    const generation=++this.versions
    const canvas=this.canvas
    let active:Painter|undefined
    try{active=gpu(canvas)}catch{/* driver refused a shader */}
    if(!active){
      this.fallback=true
      const replacement=canvas.cloneNode(false) as HTMLCanvasElement
      canvas.replaceWith(replacement)
      active=software(this.canvas=replacement)
    }
    this.engine=active
    delete this.canvas.dataset.hd
    this.canvas.dataset.engine=this.fallback?'2d':'webgl'
    this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.paused=true},{once:true})
    this.canvas.addEventListener('webglcontextrestored',()=>{this.paused=false;this.build()},{once:true})
    const install=(i:number,img:HTMLImageElement)=>{
      if(this.gone||generation!==this.versions||this.paused)return
      this.engine.texture(i,img)
      if(i===0)this.canvas.dataset.earth='ready'
      this.redraw()
    }
    // A temporarily missing layer must not leave a permanently blank globe.
    // Retry on a fresh request after the other introductory assets have started.
    low??=source.map(url=>read(url).catch(async()=>{
      await new Promise(resolve=>setTimeout(resolve,420))
      return read(url+'?retry=1')
    }))
    const first=low.map(async(p,i)=>{try{install(i,await p)}catch{this.canvas.dataset.low='partial'}})
    this.ready=first[0]
    Promise.all(first).then(()=>{
      const net=(navigator as Navigator&{connection?:{saveData?:boolean,effectiveType?:string}}).connection
      if(this.fallback||this.gone||window.snowLaunch?.saving||net?.saveData||net?.effectiveType?.includes('2g'))return
      const refine=async()=>{
        // Keep one set of textures after rotation. A phone doesn't need the
        // desktop globe's ~80 MB decoded GPU mip chain.
        const phone=matchMedia('(max-width: 740px), (max-height: 520px) and (pointer: coarse)').matches
        const textures=phone?compact:hires
        for(const i of [0,2,1]){
          if(this.inactive||document.hidden)await new Promise<void>(r=>this.resume=r)
          if(this.gone||generation!==this.versions)return
          try{install(i,await read(textures[i],true))}catch{this.canvas.dataset.hd='partial'}
        }
        if(this.canvas.dataset.hd!=='partial')this.canvas.dataset.hd='ready'
      }
      window.setTimeout(()=>{
        if(typeof requestIdleCallback==='function')requestIdleCallback(refine,{timeout:2600})
        else void refine()
      },700)
    })
  }
  suspend(on:boolean){
    this.inactive=on
    if(!on){this.resume?.();this.resume=undefined}
  }
  show(frame:Frame){if(!this.paused&&!this.gone)this.engine.paint(frame)}
  destroy(){this.gone=true;this.suspend(false);this.engine.destroy()}
}
