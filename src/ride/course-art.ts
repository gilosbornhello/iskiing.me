import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping,
  SRGBColorSpace, Vector3, type Material, type Scene,
} from 'three'
import { mix } from '../scene/field'
import type { Trail } from './course'
import type { Skater } from './dynamics'

const a=new Vector3(), b=new Vector3(), c=new Vector3(), d=new Vector3(), point=new Vector3()
const heading=new Vector3(), widthAxis=new Vector3(), base=new Vector3()
const color=new Color(), matrix=new Matrix4()

/** All eight numbers and the finish arch share a single texture and draw. */
function flags(length=500) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const g=canvas.getContext('2d')!
  for (let i=0;i<8;i++) {
    g.save()
    g.translate(i*128,0)
    g.fillStyle='#0b2642'
    g.fillRect(0,0,128,400)
    g.fillStyle=i%2?'#0084b5':'#f56627'
    g.fillRect(0,0,128,274)
    g.fillStyle='#fff'
    g.fillRect(16,20,96,7)
    g.textAlign='center'
    g.font='900 126px Manrope, sans-serif'
    g.fillText(String(i+1),64,164)
    g.lineWidth=15
    g.strokeStyle='#fff'
    for (const h of [204,292]) {
      g.beginPath()
      g.moveTo(24,h)
      g.lineTo(64,h+34)
      g.lineTo(104,h)
      g.stroke()
    }
    g.restore()
  }
  g.fillStyle='#102d49'
  g.fillRect(0,512,1024,256)
  g.fillStyle='#ff672d'
  g.fillRect(0,512,1024,13)
  g.fillStyle='#fff'
  g.font='800 94px Manrope, sans-serif'
  g.textAlign='center'
  g.fillText('iskiing.me   /   '+length+' m',512,666,952)
  for (let j=0;j<32;j++) g.fillRect(32*j,704+32*(j%2),32,32)
  const tex=new CanvasTexture(canvas)
  tex.colorSpace=SRGBColorSpace
  tex.anisotropy=4
  return tex
}

function fencing() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const g=canvas.getContext('2d')!
  g.fillStyle='#ff753494'
  g.fillRect(0,0,128,128)
  g.fillStyle='#fb6124'
  g.fillRect(0,0,128,9)
  g.fillRect(0,119,128,9)
  for (let i=0;i<128;i+=16) {
    g.fillRect(i,0,3,128)
    g.fillRect(0,i,128,2)
  }
  const tex=new CanvasTexture(canvas)
  tex.wrapS=RepeatWrapping
  tex.colorSpace=SRGBColorSpace
  tex.anisotropy=4
  return tex
}

class Panels {
  private vertices:number[]=[]
  private uv:number[]=[]
  add(a:Vector3,b:Vector3,c:Vector3,d:Vector3,l=0,t=0,r=1,bottom=1) {
    for (const v of [a,b,c,c,d,a]) this.vertices.push(v.x,v.y,v.z)
    this.uv.push(l,1-bottom,r,1-bottom,r,1-t,r,1-t,l,1-t,l,1-bottom)
  }
  mesh(material:Material) {
    if (!this.vertices.length) return
    const geom=new BufferGeometry()
    geom.setAttribute('position',new Float32BufferAttribute(this.vertices,3))
    geom.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    return new Mesh(geom,material)
  }
}

class Poles {
  private data:number[][]=[]
  put(p:Vector3,bottom:number,top:number,w:number,c:number) {
    this.data.push([p.x,p.y+(top+bottom)*.5,p.z,w,top-bottom,c])
  }
  mesh(mat:Material) {
    if (!this.data.length) return
    const m=new InstancedMesh(new BoxGeometry(),mat,this.data.length)
    this.data.forEach(([x,y,z,w,h,c],i)=>{
      m.setMatrixAt(i,matrix.makeScale(w,h,w).setPosition(x,y,z))
      m.setColorAt(i,color.setHex(c))
    })
    return m
  }
}

function strip(t:Trail,marks:Panels,s0:number,x0:number,s1:number,x1:number,half:number) {
  t.sample(s0,x0-half,a)
  t.sample(s0,x0+half,b)
  t.sample(s1,x1+half,c)
  t.sample(s1,x1-half,d)
  for (const v of [a,b,c,d]) v.y+=.04
  marks.add(a,b,c,d)
}

/** Each pennant is sewn to its post along one edge. Its other edge can
 * flex in the breeze. The finish banner is fixed between two poles. */
class Flags extends Panels {
  private readonly wind:number[]=[]
  banner(p:Vector3,x:number,w:number,y:number,h:number,n?:number) {
    const cols=n===undefined?1:6, rows=n===undefined?1:3
    const left=n===undefined ? .001 : n*.125+.002, right=n===undefined ? .999 : (n+1)*.125-.002
    const top=n===undefined ? .501 : .001, bottom=n===undefined ? .749 : .388
    const corner=(u:number,v:number,out:Vector3)=>{
      out.copy(p).addScaledVector(widthAxis,x+w*(u-.5))
      out.y+=y+h*v
    }
    const gust=(u:number,v:number)=>{
      const k=n===undefined?0:x>0?u:1-u
      this.wind.push(heading.x*k*k,heading.z*k*k,(n??0)*1.67+v*.92-k*3.3+x,k)
    }
    for (let row=0;row<rows;row++) for (let col=0;col<cols;col++) {
      const l=col/cols,r=(col+1)/cols,lo=row/rows,hi=(row+1)/rows
      corner(l,lo,a); corner(r,lo,b); corner(r,hi,c); corner(l,hi,d)
      this.add(a,b,c,d,mix(left,right,l),mix(bottom,top,hi),mix(left,right,r),mix(bottom,top,lo))
      gust(l,lo); gust(r,lo); gust(r,hi); gust(r,hi); gust(l,hi); gust(l,lo)
    }
  }
  override mesh(material:Material) {
    const m=super.mesh(material)
    m?.geometry.setAttribute('gust',new Float32BufferAttribute(this.wind,4))
    return m
  }
}

export class CourseArt {
  readonly group=new Group()
  private readonly signs=new MeshBasicMaterial({map:flags(),side:DoubleSide,transparent:true,alphaTest:.015})
  private readonly seconds={value:0}
  private readonly posts=new MeshLambertMaterial()
  private readonly nets=new MeshBasicMaterial({map:fencing(),transparent:true,depthWrite:false,
    side:DoubleSide,opacity:.82})
  private readonly powder=new MeshBasicMaterial({color:0x198aba,transparent:true,depthWrite:false,
    opacity:.34,side:DoubleSide,polygonOffset:true,polygonOffsetFactor:-1.8,polygonOffsetUnits:-2})
  private readonly line=new MeshBasicMaterial({color:0x0b8ed1,transparent:true,opacity:.67,depthWrite:false,
    side:DoubleSide,polygonOffset:true,polygonOffsetFactor:-1.7,polygonOffsetUnits:-3})
  private current?:Skater
  private lap=-1
  private finishLength=500
  private arrows?:Mesh

  constructor(scene:Scene) {
    this.group.name='Piste markers'
    this.signs.forceSinglePass=true
    this.signs.onBeforeCompile=shader=>{
      shader.uniforms.gateTime=this.seconds
      shader.vertexShader='uniform float gateTime; attribute vec4 gust; varying float fold;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float phase = gust.z + gateTime * 3.56;
          float flow = sin(phase) + 0.3 * sin(phase * 1.9);
          transformed.xz += gust.xy * (0.077 * flow + 0.032);
          transformed.y += gust.w * 0.013 * cos(phase);
          fold = gust.w * cos(phase);
        `)
      // Print the correct number on both faces. Fade fabric only when it
      // passes through the lens, especially at the end of a short course.
      shader.fragmentShader='varying float fold;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 gateUV = vMapUv;
        if (!gl_FrontFacing) {
          float columns = gateUV.y > 0.5 ? 8.0 : 1.0;
          gateUV.x = (2.0 * floor(gateUV.x * columns) + 1.0) / columns - gateUV.x;
        }
        diffuseColor *= texture2D(map, gateUV);
        diffuseColor.rgb *= 0.97 + 0.13 * fold;
        diffuseColor.a *= smoothstep(1.35, 3.35, 1.0 / gl_FragCoord.w);
      `)
    }
    this.posts.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if (gl_FragCoord.w > 1.05) discard;
      `)
    }
    scene.add(this.group)
  }

  recover() {
    // Context loss already invalidated these GPU handles. Drop the transient
    // geometry before Three binds it to the new context. Its former dispose
    // listeners must never delete objects through the restored context.
    this.group.clear()
    this.current=this.arrows=undefined
    this.lap=-1
    this.signs.map=flags(this.finishLength)
  }

  update(skier:Skater|undefined,arrows:boolean,lap=skier?.lap??0,time=skier?.clock??0) {
    this.seconds.value=time
    if (this.current!==skier || this.lap!==lap) {
      this.current=skier
      this.lap=lap
      for (const piece of this.group.children) {
        if (piece instanceof Mesh) piece.geometry.dispose()
        if (piece instanceof InstancedMesh) piece.dispose()
      }
      this.arrows=undefined
      this.group.clear()
      if (skier) this.build(skier)
    }
    if (this.arrows) this.arrows.visible=arrows
  }

  private build(skier:Skater) {
    const trail=skier.trail, race=skier.race
    if (race && Math.round(race.distance)!==this.finishLength) {
      this.finishLength=Math.round(race.distance)
      this.signs.map?.dispose()
      this.signs.map=flags(this.finishLength)
    }
    const marks=new Panels(), nets=new Panels(), poles=new Poles(), signs=new Flags(), lines=new Panels()
    const edge=(s:number,dir:number,p:Vector3)=>trail.sample(s,(trail.room(s)+.83)*dir,p)
    const open=race?Math.max(0,race.start-this.lap*trail.length):0
    const end=race?Math.min(race.start+skier.limit-this.lap*trail.length,trail.length):trail.length
    const venue=trail.run.level==='park'||trail.run.id==='ZP'
    if (!venue || race) {
      for (let i=0,s=open+9;s<end-2;s+=21,i++) {
        if (!race) {
          for (const sign of [-1,1]) strip(trail,marks,s,sign*1.34,s+1.25,.04*sign,.236)
        }
        for (const side of [-1,1]) {
          edge(s,side,point)
          poles.put(point,-.3,1.48,.061,0xe86125)
          poles.put(point,.91,1.02,.066,0xffffed)
          poles.put(point,1.12,1.38,.076,0x103b57)
          if ((i+(side>0?4:0))%8!==0 || s+21>=end-2) continue
          for (let j=0;j<7;j++) {
            const near=s+3*j
            edge(near,side,a)
            edge(near+3,side,b)
            c.copy(b); c.y+=1.18
            d.copy(a); d.y+=1.18
            nets.add(a,b,c,d,0,0,2,1)
            if (j>0) poles.put(a,-.19,1.25,.049,0xf16834)
          }
        }
      }
    }
    if (race) race.gates.forEach((gate,i)=>{
      if (gate.lap!==this.lap) return
      const {d:s,x,half}=gate
      trail.heading(s,heading)
      widthAxis.set(-heading.z,0,heading.x)
      for (const side of [-1,1]) {
        trail.sample(s,x+side*half,point)
        const tone=i%2?0x05a6cf:0xfe642a
        poles.put(point,-.48,2.82,.087,tone)
        poles.put(point,.07,.49,.097,0x102e49)
        poles.put(point,.69,.84,.091,0xf8f9fa)
        poles.put(point,2.82,2.97,.093,0xf4fdff)
        signs.banner(point,.403*side,.80,.31,2.49,i)
      }
      for (let k=0;k<6;k++) {
        const start=mix(x-half,x+half,(k+.5)/6)
        strip(trail,lines,s-.1,start,s+.1,start,half/6)
      }
      strip(trail,lines,s-1.85,x-.73,s-.89,x-.012,.132)
      strip(trail,lines,s-1.85,x+.73,s-.89,x+.012,.132)
    })
    if (race && end>=race.start+skier.limit-this.lap*trail.length-.001) {
      const pad=Math.max(3,Math.min(6.3,trail.room(end)))
      trail.heading(end,heading)
      widthAxis.set(-heading.z,0,heading.x)
      trail.sample(end,0,base)
      for (const sign of [-1,1]) {
        trail.sample(end,sign*pad,point)
        const h=base.y-point.y+3.7+pad*.46
        poles.put(point,-.5,h,.23,0x102940)
        poles.put(point,.03,1.32,.32,0xff6024)
      }
      signs.banner(base,0,pad*2+.16,3.7,.46*pad)
      strip(trail,lines,end-.5,0,end,0,pad)
    }
    this.arrows=marks.mesh(this.powder)
    for (const m of [poles.mesh(this.posts),nets.mesh(this.nets),this.arrows,
      signs.mesh(this.signs),lines.mesh(this.line)]) if (m) this.group.add(m)
  }
}
