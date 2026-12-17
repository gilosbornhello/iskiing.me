import { Vector3, Group } from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { isLift, publicItems, itemKey, itemLevel, levels, type Item, type Category, type Vector } from '../data/resorts'
import type { CameraRig } from './camera'
import type { Mountain } from './world'
import { clamp, mix } from './field'

interface DrawRoute {
  item:Item
  pts: Vector[]
  line:Line2
  border:Line2
}

function makeLine(geometry:LineGeometry, color:string, z:number) {
  const material=new LineMaterial({color,worldUnits:false,linewidth:2,alphaToCoverage:true,
    transparent:true,opacity:.84,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  const line=new Line2(geometry,material)
  line.renderOrder=z
  return line
}

const p=new Vector3()
export class Routes {
  readonly group=new Group()
  private list:DrawRoute[]=[]
  selected=''
  hover=''
  category:Category|null=null
  colored=false
  hidden=false
  private last=''
  private readonly rig:CameraRig

  constructor(world:Mountain,rig:CameraRig) {
    this.rig=rig
    for(const item of publicItems(world.atlas)) {
      const pts:Vector[]=[]
      if(isLift(item)) {
        for(const a of item.loop.slice(0,item.upSamples)) {
          pts.push([a[0],a[1]+.9,a[2]])
        }
      } else {
        item.points.forEach((a,i)=>{
          const b=item.points[i+1]
          const n=b?Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/3.5):1
          for(let j=0;j<n;j++){
            const x=b?mix(a[0],b[0],j/n):a[0],z=b?mix(a[2],b[2],j/n):a[2]
            pts.push([x,world.field.at(x,z,a[1])+.86,z])
          }
        })
      }
      const geo=new LineGeometry().setPositions(pts.flat())
      const line=makeLine(geo,levels[itemLevel(item)].color,5)
      const border=makeLine(geo,'#ffffff',4)
      if(!isLift(item)&&item.source==='estimated'){
        for(const stroke of [line,border]){
          stroke.material.dashed=true
          stroke.material.dashSize=21
          stroke.material.gapSize=13
        }
        line.computeLineDistances()
      }
      this.group.add(border,line)
      this.list.push({item,pts,line,border})
    }
    this.group.name='Trail layers'
    world.scene.add(this.group)
  }

  refresh(){
    const stamp=[this.selected,this.hover,this.category,this.colored,this.hidden,innerWidth,innerHeight].join('/')
    if(stamp===this.last)return
    this.last=stamp
    this.group.visible=!this.hidden
    if(this.hidden)return
    for(const {item,line,border} of this.list){
      const key=itemKey(item)
      const level=itemLevel(item)
      const isHot=this.selected===key || this.hover===key
      const matches=this.category ? this.category==='all'||level===this.category : this.colored
      const visible=isHot||(matches&&(!this.selected || this.colored))
      border.visible=line.visible=visible
      if(!visible) continue
      const size=(this.rig.small?.78:1)*(isHot?5.5:isLift(item)?2.55:3.35)
      line.material.linewidth=size
      line.material.opacity=isHot?1:this.selected?.24:.86
      border.material.linewidth=size+(isHot?3.4:1.7)
      border.material.opacity=this.selected&&!isHot?.26:.84
      border.renderOrder=isHot?8:3
      line.renderOrder=isHot?9:4
    }
  }

  /** Screen-space picking, then terrain occlusion. This keeps narrow pistes easy to tap. */
  hit(x:number,y:number,pad:number) {
    if (this.hidden) return null
    let best=pad*pad
    let item:Item|null=null
    let anchor:Vector|null=null
    const cam=this.rig.camera
    for(const row of this.list) {
      if(this.category&&this.category!=='all'&&this.category!==itemLevel(row.item))continue
      const pts=row.pts
      let ax=0,ay=0,prev:Vector|null=null
      const jump=this.rig.current.radius>1600?4:1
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
