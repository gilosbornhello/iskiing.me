import {
  CanvasTexture, DoubleSide, DynamicDrawUsage, LinearFilter, Mesh, MeshBasicMaterial,
  PlaneGeometry, Vector3, type Matrix4, type BufferAttribute,
} from 'three'
import { clamp, mix } from '../scene/field'
import type { Rider } from '../scene/motion'
import type { Mountain } from '../scene/world'
import { Joint } from './pattern'

const point=new Vector3(), sun=new Vector3()
const pixels=128, grid=8

/** One compact shadow receiver follows the actual snow height, including
 * the halfpipe. Project the articulated joints along the key light instead
 * of spending a second full-scene shadow pass on a single athlete. */
export class RiderShadow {
  private readonly ctx:CanvasRenderingContext2D
  private readonly image:CanvasTexture
  private readonly world:Mountain
  private readonly indoor:boolean
  readonly mesh:Mesh<PlaneGeometry,MeshBasicMaterial>
  private x=0
  private z=0
  private h=0
  private sx=0
  private sz=0
  private nx=0
  private nz=0
  private fx=0
  private fz=0

  constructor(world:Mountain) {
    this.world=world
    this.indoor=!!world.scene.getObjectByName('Hall_Trusses')
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=pixels
    const c=this.ctx=canvas.getContext('2d')!
    c.lineCap=c.lineJoin='round'
    c.strokeStyle='#fff'
    this.image=new CanvasTexture(canvas)
    this.image.generateMipmaps=false
    this.image.minFilter=LinearFilter
    const g=new PlaneGeometry(1,1,grid,grid).rotateX(-Math.PI/2)
    ;(g.attributes.position as BufferAttribute).setUsage(DynamicDrawUsage)
    const mesh=this.mesh=new Mesh(g,new MeshBasicMaterial({
      map:this.image,transparent:true,depthWrite:false,color:0x24476f,side:DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3,
    }))
    mesh.frustumCulled=false
    mesh.name='Skier silhouette'
  }

  private at(m:Matrix4,x=0,y=0,z=0) {
    point.set(x,y,z).applyMatrix4(m)
    const gap=point.y-this.h+this.nx*(point.x-this.x)+this.nz*(point.z-this.z)
    point.x+=this.sx*gap-this.fx
    point.z+=this.sz*gap-this.fz
  }
  private start(m:Matrix4,x=0,y=0,z=0) {
    this.at(m,x,y,z)
    this.ctx.beginPath()
    this.ctx.moveTo(point.x,point.z)
  }
  private end(m:Matrix4,width:number,x=0,y=0,z=0) {
    this.at(m,x,y,z)
    this.ctx.lineTo(point.x,point.z)
    this.ctx.lineWidth=width
    this.ctx.stroke()
  }

  private body(m:Matrix4[],board:boolean) {
    const deck=m[Joint.Deck], chest=m[Joint.Torso], head=m[Joint.Head]
    this.start(chest,0,.74,.069)
    this.end(chest,.364,0,1.133,-.073)
    this.start(head,0,.034)
    this.end(head,.278,0,.201)
    for (let i=0;i<2;i++) {
      const hip=m[Joint.ThighL+i], knee=m[Joint.ShinL+i], foot=m[Joint.BootL+i]
      const shoulder=m[Joint.ArmL+i], elbow=m[Joint.SleeveL+i], hand=m[Joint.HandL+i]
      this.start(hip)
      this.end(knee,.203)
      this.start(knee)
      this.end(foot,.172,0,.106)
      this.start(shoulder)
      this.end(elbow,.184)
      this.start(elbow)
      this.end(hand,.153)
      if (board) continue
      this.start(hand)
      this.end(m[Joint.PoleL+i],.025,0,1)
      const x=(2*i-1)*.158
      this.start(deck,x,.067,-.86)
      this.end(deck,.111,x,.027,.85)
    }
    if (board) {
      this.start(deck,0,.047,-.626)
      this.end(deck,.28,0,.047,.626)
    }
  }

  update(m:Matrix4[],r:Rider,h:number,normal:Vector3) {
    const night=this.world.night.value
    const lamp=this.world.sun
    sun.subVectors(lamp.position,lamp.target.position).normalize()
    if (this.indoor) sun.set(-.34,1,.16)
    else sun.y+=night**3*.68
    this.nx=normal.x/Math.max(normal.y,.36)
    this.nz=normal.z/Math.max(normal.y,.36)
    const dot=this.nx*sun.x+sun.y+this.nz*sun.z
    const mesh=this.mesh
    mesh.visible=dot>.068 && r.air<7.2
    if (!mesh.visible) return
    this.x=r.pos.x
    this.z=r.pos.z
    this.h=h
    this.sx=clamp(-sun.x/Math.max(.26,dot),-2.66,2.66)
    this.sz=clamp(-sun.z/Math.max(.26,dot),-2.66,2.66)
    this.fx=this.x+this.sx*(r.air+.788)
    this.fz=this.z+this.sz*(r.air+.788)
    const length=3.05+1.11*Math.max(Math.abs(this.sx),Math.abs(this.sz))
    const scale=pixels/length
    const c=this.ctx
    c.resetTransform()
    c.clearRect(0,0,pixels,pixels)
    c.setTransform(scale,0,0,scale,.5*pixels,.5*pixels)
    this.body(m,r.board)
    this.image.needsUpdate=true
    mesh.material.opacity=(this.indoor?.215:mix(.345,.185,night))*
      clamp(4.4*(dot-.068))*clamp(1-r.air/7.2)
    mesh.position.set(this.fx,h,this.fz)
    const vertex=mesh.geometry.attributes.position
    for (let j=0;j<=grid;j++) for (let i=0;i<=grid;i++) {
      const x=(i/grid-.5)*length, z=(j/grid-.5)*length
      const rise=r.height.at(this.fx+x,this.fz+z,h)-h
      vertex.setXYZ(j*(grid+1)+i,x,rise+.034,z)
    }
    vertex.needsUpdate=true
  }
}
