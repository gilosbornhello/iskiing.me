import { Vector3, Group, Frustum, Matrix4, Sphere } from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { isLift, publicItems, itemKey, itemLevel, levels, type Item, type Category, type Level, type Vector } from '../data/resorts'
import type { CameraRig } from './camera'
import type { Mountain } from './world'
import { clamp, mix } from './field'

type Ink={line:LineSegments2,border:LineSegments2}
interface DrawRoute {
  item:Item
  pts: Vector[]
  bounds?:Sphere
  ink?:Ink
}

function makeLine(geometry:LineSegmentsGeometry, color:string, z:number) {
  const material=new LineMaterial({color,worldUnits:false,linewidth:2,alphaToCoverage:true,
    transparent:true,opacity:.84,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  const line=geometry instanceof LineGeometry?new Line2(geometry,material):new LineSegments2(geometry,material)
  line.renderOrder=z
  return line
}

const p=new Vector3(),frustum=new Frustum(),transform=new Matrix4()
export class Routes {
  readonly group=new Group()
  private list:DrawRoute[]=[]
  private readonly dense:boolean
  private readonly batches:{level:Level,ink:Ink,coarse:boolean}[]=[]
  selected=''
  hover=''
  category:Category|null=null
  colored=false
  hidden=false
  sector=false
  private last=''
  private readonly rig:CameraRig

  constructor(world:Mountain,rig:CameraRig) {
    this.rig=rig
    const items=publicItems(world.atlas)
    // Estimated lines have per-run dash distances. Keep those individual.
    this.dense=items.length>96&&!items.some(i=>!isLift(i)&&i.source==='estimated')
    for(const item of items) {
      const pts:Vector[]=[]
      if(isLift(item)) {
        for(const a of item.loop.slice(0,item.upSamples))pts.push([a[0],a[1]+.9,a[2]])
      } else {
        item.points.forEach((a,i)=>{
          const b=item.points[i+1]
          const n=b?Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/(this.dense?10:3.5)):1
          for(let j=0;j<n;j++){
            const x=b?mix(a[0],b[0],j/n):a[0],z=b?mix(a[2],b[2],j/n):a[2]
            pts.push([x,world.field.at(x,z,a[1])+.86,z])
          }
        })
      }
      if(this.dense){
        // Conservative bounds for hit testing when only a valley is visible.
        const center=new Vector3(...pts[Math.floor(pts.length/2)])
        let r2=0
        for(const point of pts)r2=Math.max(r2,p.fromArray(point).distanceToSquared(center))
        this.list.push({item,pts,bounds:new Sphere(center,Math.sqrt(r2)+24)})
      }else this.list.push({item,pts})
    }
    this.group.name='Trail layers'
    world.scene.add(this.group)
  }

  private draw(geometry:LineSegmentsGeometry,level:Level){
    const line=makeLine(geometry,levels[level].color,5)
    const border=makeLine(geometry,'#ffffff',4)
    this.group.add(border,line)
    return {line,border}
  }

  // Independently capped segments avoid drawing false bridges between runs.
  // Build the overlay only on demand. Most exhibition shots never use it.
  private batch(coarse:boolean){
    const groups=new Map<Level,DrawRoute[]>()
    for(const row of this.list){
      const key=itemLevel(row.item)
      if(!groups.has(key))groups.set(key,[])
      groups.get(key)!.push(row)
    }
    for(const [level,rows] of groups){
      const n=rows.reduce((total,row)=>total+row.pts.length-1,0)
      const coordinates=new Float32Array(6*n)
      let offset=0
      for(const {pts} of rows){
        let prev=0
        for(let i=1;i<pts.length;i++){
          // In the overview many intermediate samples are much closer than a pixel.
          // Never simplify a selected line, picking geometry or the actual ride.
          if(coarse && i+1<pts.length){
            const a=pts[prev],b=pts[i]
            if(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<32)continue
          }
          coordinates.set(pts[prev],offset)
          coordinates.set(pts[i],offset+3)
          prev=i
          offset+=6
        }
      }
      const geometry=new LineSegmentsGeometry().setPositions(coarse?coordinates.slice(0,offset):coordinates)
      this.batches.push({level,coarse,ink:this.draw(geometry,level)})
    }
  }

  private style({line,border}:Ink,level:Level,hot:boolean,subtle:boolean){
    const size=(this.rig.small?.78:1)*(hot?5.5:subtle?1.86:level==='lift'?2.55:3.35)
    line.material.linewidth=size
    line.material.opacity=hot?1:subtle?.62:this.selected?.24:.86
    border.material.linewidth=size+(hot?3.4:subtle?1:1.7)
    border.material.opacity=subtle?.56:this.selected&&!hot?.26:.84
    border.renderOrder=hot?8:3
    line.renderOrder=hot?9:4
  }

  refresh(){
    const coarse=this.list.length>320&&this.rig.metersPerPixel>7
    const stamp=[coarse,this.selected,this.hover,this.category,this.colored,this.hidden,this.sector,innerWidth,innerHeight].join('/')
    if(stamp===this.last)return
    this.last=stamp
    this.group.visible=!this.hidden
    if(this.hidden)return
    const subtle=this.sector&&!this.category&&!this.colored&&!this.selected
    const matches=(level:Level)=>(this.category?this.category==='all'||level===this.category:subtle||this.colored)&&(!this.selected||this.colored)
    if(this.dense&&(this.colored||this.category||subtle)&&!this.batches.some(row=>row.coarse===coarse))this.batch(coarse)
    for(const {level,ink,coarse:low} of this.batches){
      ink.line.visible=ink.border.visible=low===coarse&&matches(level)
      if(ink.line.visible)this.style(ink,level,false,subtle)
    }
    for(const row of this.list){
      const {item,pts}=row
      const key=itemKey(item)
      const level=itemLevel(item)
      const hot=this.selected===key || this.hover===key
      const visible=hot||(!this.dense&&matches(level))
      if(!visible){
        if(row.ink)row.ink.line.visible=row.ink.border.visible=false
        continue
      }
      if(!row.ink){
        row.ink=this.draw(new LineGeometry().setPositions(pts.flat()),level)
        if(!isLift(item)&&item.source==='estimated'){
          for(const stroke of [row.ink.line,row.ink.border]){
            stroke.material.dashed=true
            stroke.material.dashSize=21
            stroke.material.gapSize=13
          }
          row.ink.line.computeLineDistances()
        }
      }
      row.ink.line.visible=row.ink.border.visible=true
      this.style(row.ink,level,hot,subtle)
    }
  }

  /** Screen-space picking, then terrain occlusion. This keeps narrow pistes easy to tap. */
  hit(x:number,y:number,pad:number) {
    if (this.hidden) return null
    let best=pad*pad
    let item:Item|null=null
    let anchor:Vector|null=null
    const cam=this.rig.camera
    if(this.dense)frustum.setFromProjectionMatrix(transform.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    for(const row of this.list) {
      if(row.bounds&&!frustum.intersectsSphere(row.bounds))continue
      if(this.category&&this.category!=='all'&&this.category!==itemLevel(row.item))continue
      const pts=row.pts
      let ax=0,ay=0,prev:Vector|null=null
      const jump=this.rig.current.radius>1600&&!this.dense?4:1
      for(let i=0;i<pts.length;i+=jump) {
        const v=pts[i]
        p.fromArray(v).project(cam)
        if(p.z>1||p.z< -1){prev=null;continue}
        const bx=(p.x+1)*innerWidth/2,by=(1-p.y)*innerHeight/2
        if(prev&&x>=Math.min(ax,bx)-pad&&x<=Math.max(ax,bx)+pad&&y>=Math.min(ay,by)-pad&&y<=Math.max(ay,by)+pad){
          const dx=bx-ax,dy=by-ay
          const t=clamp(((x-ax)*dx+(y-ay)*dy)/Math.max(.01,dx*dx+dy*dy))
          const dist=(ax+dx*t-x)**2+(ay+dy*t-y)**2
          if(dist<best){
            best=dist
            item=row.item
            anchor=[mix(prev[0],v[0],t),mix(prev[1],v[1],t),mix(prev[2],v[2],t)]
          }
        }
        ax=bx;ay=by;prev=v
      }
    }
    return anchor&&!this.rig.isOccluded(anchor)?item:null
  }
}
