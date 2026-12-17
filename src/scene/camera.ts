import { Box3, PerspectiveCamera, Raycaster, Vector2, Vector3, type Mesh } from 'three'
import { resort, isLift, type Item, type Atlas } from '../data/resorts'
import { Way, clamp, ease, mix, type HeightField } from './field'
import { Carrier, type Rider } from './motion'
import type { Guest } from './traffic'

// Time from the actual take-off edge. The public run clock slows down on
// the short, 66-degree kicker, so distance alone would make the head snap.
function fromLip(g:Rider){
  return g.timeAt(g.progress)-g.timeAt(g.jumpList[0].d/g.distance)
}

interface Pose {
  target:Vector3
  yaw:number
  tilt:number
  radius:number
  cx:number
  cy:number
  fov:number
}
type Frame='home'|'index'|'detail'|'follow'|'free'
const point=new Vector3(), right=new Vector3(), cursor=new Vector2(), eye=new Vector3()
const ray=new Raycaster()
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

function apply(dst:Pose,src:Pose,k:number) {
  dst.radius=Math.exp(mix(Math.log(dst.radius),Math.log(src.radius),k))
  dst.target.lerp(src.target,k)
  dst.tilt=mix(dst.tilt,src.tilt,k)
  dst.yaw+=wrap(src.yaw-dst.yaw)*k
  dst.cx=mix(dst.cx,src.cx,k)
  dst.cy=mix(dst.cy,src.cy,k)
  dst.fov=mix(dst.fov,src.fov,k)
}

export class CameraRig {
  readonly camera=new PerspectiveCamera(30,1,.32,36000)
  readonly current:Pose={target:new Vector3(),yaw:0,tilt:.68,radius:5000,cx:.5,cy:.5,fov:30}
  readonly goal:Pose={...this.current,target:new Vector3()}
  private readonly bounds:Vector3[]=[]
  private readonly snow:Mesh
  private readonly field:HeightField
  private width=0
  private height=0
  private homeRadius=7000
  private sector=0
  private panX=1900
  private panZ=1600
  private readonly regional=resort.id!=='yunding'
  private guest:Guest|null=null
  private item:Item|null=null
  private lap=0
  private dragOffset=0
  private liftAngle=0
  private followDistance=1
  private cutNext=false
  eyeView=false
  presentation=false
  frame:Frame='home'
  spinning=false
  captureCut?:()=>void
  panelArea?:()=>DOMRect | undefined
  private switching=false
  private draggingTimeline=false
  reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
  private readonly exhibit:boolean
  constructor(snow:Mesh, field:HeightField,atlas?:Atlas) {
    this.exhibit=!!atlas
    this.snow=snow
    this.field=field
    if(this.regional){
      snow.geometry.computeBoundingBox()
      const box=snow.geometry.boundingBox!
      this.panX=Math.max(Math.abs(box.min.x),Math.abs(box.max.x))*1.05
      this.panZ=Math.max(Math.abs(box.min.z),Math.abs(box.max.z))*1.05
    }
    // Relief meshes include broad, empty survey margins. Frame the trail
    // network instead, retaining enough room for the stations and labels.
    if(atlas){
      for(const line of [...atlas.routes,...atlas.lifts]){
        const points=isLift(line)?line.loop:line.points
        const stride=Math.ceil(points.length/180)
        for(let i=0;i<points.length;i+=stride)this.bounds.push(new Vector3(...points[i]))
        this.bounds.push(new Vector3(...points.at(-1)!))
      }
      return
    }
    const xyz=snow.geometry.getAttribute('position')
    for(let i=0;i<xyz.count;i+=24){
      const v=new Vector3().fromBufferAttribute(xyz,i)
      this.bounds.push(v)
      this.bounds.push(v.clone().setY(-8))
    }
  }
  get small(){return this.width<=730}
  get short(){return this.height<=570&&this.width>this.height}
  get sheet(){return this.small&&!this.short}
  get exploring(){return this.spinning||this.frame==='free'}
  get metersPerPixel(){return 2*this.current.radius*Math.tan(this.current.fov*Math.PI/360)/this.height}

  resize(width:number,height:number) {
    const first=this.width===0
    this.width=width
    this.height=height
    if(this.frame==='home') this.home(false,this.sector)
    else if(this.frame==='index')this.index()
    else if(this.frame==='detail' && this.item) this.detail(this.item)
    else if(this.frame==='follow' && this.guest)this.track(this.guest)
    if(first) {
      apply(this.current,this.goal,1)
      if(!this.reduced){
        this.current.radius*=1.08
        this.current.yaw-=.085
      }
    }
    this.position()
  }

  private fit(points:Vector3[],width:number,height:number) {
    const a=this.goal.yaw, e=this.goal.tilt
    const tall=Math.tan(this.goal.fov*Math.PI/360)
    const wide=tall*this.width/this.height
    const ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(e),st=Math.sin(e)
    let r=0
    for(const v of points) {
      const dx=v.x-this.goal.target.x,dy=v.y-this.goal.target.y,dz=v.z-this.goal.target.z
      const x=dx*ca-dz*sa
      const y=dy*ct-(dx*sa+dz*ca)*st
      const z=dy*st+(dx*sa+dz*ca)*ct
      r=Math.max(r,z+Math.abs(x)/(wide*width),z+Math.abs(y)/(tall*height))
    }
    return r
  }

  home(stop=true,sector=0) {
    this.sector=sector
    this.switching=true
    this.frame='home'
    this.guest=null
    this.item=null
    if(stop)this.spinning=false
    const mobile=this.sheet, short=this.short
    this.goal.target.set(...resort.center)
    this.goal.yaw=mobile&&!this.regional?-.62:resort.heading
    this.goal.tilt=this.exhibit?(mobile?.77:.545):mobile?.95:resort.tilt
    this.goal.fov=mobile?48:30
    this.goal.cx=mobile?.524:short?.535:.53
    this.goal.cy=mobile?.508:short?.488:.47
    if(this.exhibit){
      this.goal.cx=mobile?.495:short?.522:.54
      this.goal.cy=mobile?.534:short?.48:.47
      // Centre the rotated outline instead of the north-aligned source grid.
      const {yaw,tilt,target}=this.goal
      const u=new Vector3(Math.cos(yaw),0,-Math.sin(yaw))
      const v=new Vector3(-Math.sin(yaw)*Math.sin(tilt),Math.cos(tilt),-Math.cos(yaw)*Math.sin(tilt))
      for(const axis of [u,v]){
        let lo=Infinity,hi=-Infinity
        for(const point of this.bounds){
          const t=point.dot(axis)
          lo=Math.min(lo,t);hi=Math.max(hi,t)
        }
        target.addScaledVector(axis,(lo+hi)*.5-target.dot(axis))
      }
    }
    this.homeRadius=this.fit(this.bounds,mobile?.904:short?.815:.861,mobile?.594:short?.647:.729)
    this.goal.radius=this.homeRadius
    const local=this.exhibit&&resort.sectors?.[sector-1]
    if(local){
      this.goal.target.fromArray(local.center)
      this.goal.yaw=local.yaw+.42
      this.goal.tilt=mobile?.82:.69
      this.goal.cy=mobile?.553:.5
      this.goal.radius=Math.min(this.homeRadius,Math.max(mobile?3850:3250,Math.min(8200,local.length*(mobile?2.15:2.72))))
    }
  }

  /** Frame the exact area left by the responsive panel or the bottom sheet. */
  private unobstructed(detail:boolean) {
    const area=this.panelArea?.(), w=Math.max(this.width,1),h=Math.max(this.height,1)
    const left=this.sheet?0:(area?.right??Math.min(w*.35,383))+(detail?42:14)
    const right=w-(this.sheet?0:this.short?52:92)
    const top=this.sheet?(detail?111:69):this.short?(detail?101:53):detail?145:87
    const bottom=this.sheet?(area?.top??h*.55-76)-16:h-(this.short?68:112)
    this.goal.cx=clamp((left+right)/(2*w),.45,.78)
    this.goal.cy=clamp((top+bottom)/(2*h),.195,.58)
    return [clamp((right-left)/w,.21,.95),clamp((bottom-top)/h,.12,.85)]
  }

  index(){
    this.home()
    this.frame='index'
    const [wide,tall]=this.unobstructed(false)
    this.goal.yaw=this.sheet&&!this.regional?-.16:resort.heading
    this.goal.tilt=this.sheet?.64:.70
    this.goal.radius=this.fit(this.bounds,wide*.97,tall*.96)
  }

  detail(item:Item) {
    this.switching=true
    this.frame='detail'
    this.guest=null
    this.spinning=false
    this.item=item
    const raw=isLift(item)?item.loop.slice(0,item.upSamples):item.points
    const pts=raw.map(row=>new Vector3(...row))
    new Box3().setFromPoints(pts).getCenter(this.goal.target)
    this.goal.yaw=isLift(item)?-.36:.32
    this.goal.tilt=.88
    this.goal.fov=this.small?46:32
    const [wide,tall]=this.unobstructed(true)
    this.goal.radius=Math.max(190,this.fit(pts,Math.min(this.sheet?.78:.59,wide*.87),Math.min(.675,tall*.95)))
  }

  focus(position:readonly number[],radius:number,yaw=0) {
    this.switching=true
    this.free()
    this.goal.target.fromArray(position)
    this.goal.radius=radius
    this.goal.yaw=yaw
    this.goal.tilt=.51
    this.goal.cx=.5
    this.goal.cy=.5
    this.goal.fov=36
  }
  view(item:Item,t:number) {
    const path=new Way(isLift(item)?item.loop.slice(0,item.upSamples):item.points)
    this.focus(path.get(t*path.length,point).toArray(),170,-.5)
    this.scrub()
    this.unobstructed(true)
  }

  cutToNext(){this.cutNext=true}

  eye(active:boolean) {
    if(active===this.eyeView)return
    this.eyeView=active
    this.cutNext=true
    this.followDistance=1
    this.dragOffset=this.liftAngle=0
  }

  follow(guest:Guest) {
    this.switching=true
    this.frame='follow'
    this.spinning=false
    this.guest=guest
    this.lap=guest.lap
    this.dragOffset=0
    this.liftAngle=0
    this.followDistance=1
    this.track(guest)
  }

  /** Relative offsets survive a change in aspect ratio. Serialise only the
   * visitor's own adjustments, never absolute world-space coordinates. */
  get framing(){
    return [this.dragOffset%(Math.PI*2),this.liftAngle,this.followDistance]
  }

  restoreFraming(offset:string|null){
    if(!offset||!this.guest)return
    const parts=offset.split(',').map(Number)
    if(parts.length!==3||!parts.every(Number.isFinite))return
    const [yaw,pitch,distance]=parts
    if(Math.abs(yaw)>6.284||Math.abs(pitch)>1.11||distance<.29||distance>8.2)return
    this.orbit(-yaw,pitch)
    this.zoom(distance)
  }

  scrub(){ this.draggingTimeline=true }

  free() {
    this.frame='free'
    this.spinning=false
    this.guest=null
    this.item=null
  }

  private track(g:Guest) {
    const lift=g instanceof Carrier
    if(this.eyeView){
      const chair=lift&&!g.cabin
      this.goal.target.copy(g.pos)
      this.goal.radius=6
      this.goal.fov=clamp((chair?(this.small?80:72):lift?(this.small?76:66):(this.small?92:85))*this.followDistance,36,100)
      this.goal.cx=this.goal.cy=.5
      // Look towards the next turn without rolling the viewer through a flip.
      // A passenger sits below the rope and can look out to either side.
      const s=lift?0:g.name==='HP'?.23:g.name==='MO'||g.name==='ZP'?.24:.60
      const bearing=Math.atan2(-mix(g.forward.x,g.direction.x,s),-mix(g.forward.z,g.direction.z,s))
      let pitch=(chair?.324:lift?.20:g.name==='HP'?.07:.292)-Math.asin(clamp(g.forward.y,-.7,.65))*(lift?.61:.91)
      // Leave room for the upturned nose above the transport bar even on
      // shallow grades. Both setups use the same optical centre and framing.
      if(!lift&&g.name!=='HP'&&g.name!=='AE')pitch+=clamp(.166+g.forward.y*.376,.008,.178)
      if(!lift&&g.name==='AE'){
        const t=fromLip(g)
        // Raise the gaze to the lip before the board pitches up. Stabilise
        // against the horizon, then look for the landing through the arc.
        const raise=ease((t+1.92)/1.5)*(1-ease((t+.18)/1.6))
        pitch=mix(pitch,-.24,raise)
      }
      this.goal.yaw=bearing+this.dragOffset
      this.goal.tilt=clamp(pitch+this.liftAngle,-1.08,1.42)
      return
    }
    const detail=lift||g.name==='HP'||g.name==='AE'
    const parallel=!lift && g.name==='PGS'
    const aerial=!lift&&g.name==='AE'
    const group=!lift&&g.cross
    const mogul=!lift&&g.name==='MO'
    const slope=!lift&&g.name==='SS'&&this.presentation
    const station=lift?1-ease((Math.min(g.progress,g.lift.upEnd-g.progress)*g.path.length-10)/27):0
    const span=Math.tan((this.small?54:45)*Math.PI/360)*(this.width/this.height||1)
    const shot=aerial?17.3:mogul?13.8:slope?14.7:lift?22:detail?30:21
    const radius=(parallel?Math.max(31,18/span):group?Math.max(24,10/span):shot*(this.small&&!slope?1.21:1))*
      this.followDistance*(1-station*.62)
    this.goal.radius=radius
    this.goal.yaw=Math.atan2(-g.forward.x,-g.forward.z)+this.dragOffset+(lift?Math.PI+.145:detail?.315:parallel?.085:this.small?-.034:.085)
    this.goal.tilt=clamp((lift?Math.asin(clamp(g.forward.y,-.5,.7))-.103:(detail?.32:.185)-g.forward.y*.85)+this.liftAngle,lift?-.21:.04,1.45)
    if(lift)this.goal.tilt=mix(this.goal.tilt,-.025+this.liftAngle,station)
    if(lift&&g.lift.flight){
      this.goal.radius=(this.small?38:31)*this.followDistance
      this.goal.yaw+=.84
      this.goal.tilt=clamp(.26+this.liftAngle,-.1,1.38)
    }
    if(parallel){
      this.goal.tilt=clamp(.558-g.forward.y*.55+this.liftAngle,.15,1.41)
      this.goal.yaw-=.085
    }
    if(aerial){
      // A side-on travelling shot makes the flip and the height of the jump visible.
      const metres=g.distance*g.progress
      const low=ease((metres-79)/9)*(1-ease((metres-95)/9))
      this.goal.tilt=clamp(.436-.275*low+this.liftAngle,-.34,1.24)
      this.goal.yaw+=1.244
    }
    if(mogul){
      this.goal.tilt=clamp(.16-.57*g.forward.y+this.liftAngle,.08,1.35)
      this.goal.yaw+=.39
    }
    if(slope){
      this.goal.tilt=.25-.28*g.forward.y
      this.goal.yaw-=this.small?1.001:1.12
    }
    this.goal.target.copy(g.pos).addScaledVector(g.forward,lift?-1.25:aerial?.52:group?4.87:radius*.116)
    this.goal.target.y+=lift?-1.42:aerial?.65:mogul?.97:1.21
    if(group){
      const offset=g.line*3.35
      this.goal.target.x-=g.forward.z*offset
      this.goal.target.z+=g.forward.x*offset
      this.goal.tilt=clamp(.385-.73*g.forward.y+this.liftAngle,.08,1.4)
    }
    if(parallel){
      // Frame both racers in the paired event and leave room for the gates.
      const n=(g.line<0?1:-1)*g.run.gates!.lane
      const len=Math.max(.01,Math.hypot(g.forward.x,g.forward.z))
      this.goal.target.x-=n*g.forward.z/len
      this.goal.target.z+=n*g.forward.x/len
    }
    if(!lift && g.name==='HP'){
      // The camera runs above the pipe centre, even as the athlete climbs either lip.
      // Keep some of the side-to-side movement on screen to reveal the full wall height.
      const center=g.path.get(g.progress*g.distance,point)
      const tx=g.forward.x,tz=g.forward.z
      const offset=((g.pos.x-center.x)*tz-(g.pos.z-center.z)*tx)/Math.max(.01,Math.hypot(tx,tz))
      const weight=this.width<this.height?.74:.56
      const tilt=this.goal.tilt
      this.goal.yaw=Math.atan2(-tx,-tz)+this.dragOffset+
        Math.asin(clamp(offset*weight/(radius*Math.cos(tilt)),-.84,.84))
      this.goal.target.x-=(g.pos.x-center.x)*(1-weight)
      this.goal.target.z-=(g.pos.z-center.z)*(1-weight)
      this.goal.target.y-=(g.pos.y-center.y-3)*.35
    }
    this.goal.cx=.5
    this.goal.cy=this.small?.492:.521
    this.goal.fov=this.small?54:45
  }

  orbit(dx:number,dy:number) {
    this.spinning=false
    if(this.guest) {
      this.dragOffset-=dx
      this.liftAngle=clamp(this.liftAngle+dy,this.eyeView?-1.1:-.44,1)
    } else {
      this.free()
      this.goal.yaw-=dx
      this.goal.tilt=clamp(this.goal.tilt+dy,.10,1.548)
    }
  }

  north(){
    if(this.guest){this.liftAngle=0; this.dragOffset=0;return}
    this.free()
    this.goal.yaw=-Math.PI/2
    this.goal.tilt=1.53
  }

  pan(dx:number,dy:number) {
    if(this.guest){this.orbit(dx*.003,dy*.004);return}
    this.free()
    const k=this.metersPerPixel, a=this.current.yaw
    const u=-dx*k, v=dy*k/Math.max(.32,Math.sin(this.current.tilt))
    const p=this.goal.target
    p.x=clamp(p.x+u*Math.cos(a)-v*Math.sin(a),-this.panX,this.panX)
    p.z=clamp(p.z-u*Math.sin(a)-v*Math.cos(a),-this.panZ,this.panZ)
    p.y=this.field.at(p.x,p.z,p.y)
  }

  zoom(factor:number,x?:number,y?:number) {
    this.spinning=false
    if(this.guest) {
      this.followDistance=clamp(this.followDistance*factor,this.eyeView?.48:.29,this.eyeView?1.42:8.2)
      return
    }
    this.free()
    const prev=this.goal.radius
    this.goal.radius=clamp(prev*factor,7.6,Math.max(6000,this.homeRadius*1.75))
    if (x!==undefined && y!==undefined) {
      const anchor=this.hit(x,y)
      if (anchor) this.goal.target.lerp(anchor,clamp(1-this.goal.radius/prev,-.43,.85))
    } else if(prev>100 && this.goal.radius<800) {
      const p=this.goal.target
      p.y=mix(p.y,this.field.at(p.x,p.z,p.y),.4)
    }
    if(this.goal.radius<200){
      const p=this.goal.target
      p.y=this.field.at(p.x,p.z,p.y)
    }
  }

  hit(x:number,y:number){
    cursor.set(x/this.width*2-1,1-y/this.height*2)
    ray.setFromCamera(cursor,this.camera)
    return ray.intersectObject(this.snow,false)[0]?.point
  }

  private position(){
    const p=this.current
    const cam=this.camera
    cam.fov=p.fov
    cam.near=clamp(p.radius*.002,.14,this.regional?150:4)
    if(this.regional)cam.far=Math.max(36000,p.radius+3*Math.max(this.panX,this.panZ))
    cam.setViewOffset(this.width,this.height,(.5-p.cx)*this.width,(.5-p.cy)*this.height,this.width,this.height)
    const rider=this.guest
    if(this.eyeView&&rider){
      const cabin=rider instanceof Carrier
      cam.near=.083
      cam.updateProjectionMatrix()
      cam.position.copy(rider.pos)
      let roll=0
      if(cabin){
        // Keep the lens inside the cabin, or in the vacant chair seat.
        cam.position.x-=rider.direction.z*rider.seatX
        cam.position.z+=rider.direction.x*rider.seatX
        cam.position.y-=rider.cabin?1.88:1.656
        if(!rider.cabin)cam.position.addScaledVector(rider.direction,-.122)
      }else{
        cam.position.y+=1.5
        if(rider.name==='HP'){
          cam.position.x+=rider.normal.x*.94
          cam.position.z+=rider.normal.z*.94
        }else if(rider.name==='AE'){
          const t=fromLip(rider)
          const shift=.72*ease((t+.55)/.47)*(1-ease(t/.76))
          const k=shift/Math.max(.1,Math.hypot(rider.forward.x,rider.forward.z))
          cam.position.x-=rider.forward.x*k
          cam.position.z-=rider.forward.z*k
        }else{
          // A low, bent-knee helmet position, just behind the boot centre.
          cam.position.y-=.135
          cam.position.x-=rider.direction.x*.162
          cam.position.z-=rider.direction.z*.162
        }
        roll=this.reduced?0:clamp(rider.roll*.29,-.115,.115)
      }
      cam.rotation.set(-p.tilt,p.yaw,roll,'YXZ')
      cam.updateMatrixWorld(true)
      return
    }
    const d=p.radius*Math.cos(p.tilt)
    cam.position.set(d*Math.sin(p.yaw),p.radius*Math.sin(p.tilt),d*Math.cos(p.yaw)).add(p.target)
    if(p.radius<2250) {
      const clearance=clamp(p.radius*.095,1.4,32)
      const y=this.field.at(cam.position.x,cam.position.z)+clearance
      cam.position.y=Math.max(y,cam.position.y)
    }
    if(this.guest&&!(this.guest instanceof Carrier)&&p.radius<160){
      // Lift the viewpoint over a convex roll before it hides the tracked skier.
      const subject=this.guest.pos,eye=cam.position
      const y=subject.y+1.
      for(let i=1;i<14;i++){
        const f=i/14
        const x=mix(subject.x,eye.x,f),z=mix(subject.z,eye.z,f)
        const ground=this.field.at(x,z)+.48
        if(ground>mix(y,eye.y,f))eye.y=y+(ground-y)/f
      }
    }
    cam.lookAt(p.target)
    cam.updateMatrixWorld(true)
  }

  update(dt:number,simulate:boolean) {
    const g=this.guest
    if (g) this.track(g)
    if(this.spinning && simulate && !g) {
      this.goal.yaw+=dt*.103
      if(this.frame==='home'&&!this.sector)this.goal.radius=Math.max(this.homeRadius*.965,this.fit(this.bounds,this.sheet?.9:.86,this.sheet?.59:.711))
    }
    const k=this.reduced?1:1-Math.exp(-dt*(g?5.4:6.3))
    const changed=!!g&&g.lap!==this.lap
    const gap=this.goal.target.distanceTo(this.current.target)
    const cut=this.cutNext||changed||(this.switching&&this.current.radius<700&&this.goal.radius<700&&gap>this.current.radius*.92)
    if(cut&&!this.reduced&&!this.draggingTimeline)this.captureCut?.()
    const snap=cut||(this.draggingTimeline&&gap>this.goal.radius*.5)
    this.cutNext=this.switching=this.draggingTimeline=false
    apply(this.current,this.goal,snap?1:k)
    if(g){
      // Follow without letting a fast skier run off frame, but smooth the bearing on switchbacks.
      if(this.current.radius<this.goal.radius*1.75 && !this.reduced) this.current.target.lerp(this.goal.target,1-Math.exp(-dt*13))
      this.lap=g.lap
    }
    this.position()
  }

  project(position:readonly number[],out:Vector3) {
    return out.fromArray(position).project(this.camera)
  }

  isOccluded(v:readonly number[]) {
    eye.copy(this.camera.position)
    point.fromArray(v)
    right.subVectors(eye,point)
    const dist=right.length()
    const step=clamp(14/dist,.004,.1)
    for(let u=step;u<.995;u+=step){
      const y=point.y+right.y*u
      if(y>590)break
      if(this.field.at(point.x+right.x*u,point.z+right.z*u)>y+3) return true
    }
    return false
  }
}
