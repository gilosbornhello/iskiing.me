import { Vector3 } from 'three'
import { CameraRig } from '../scene/camera'
import { clamp, ease, mix } from '../scene/field'
import { Carrier, type Rider } from '../scene/motion'
import type { Guest } from '../scene/traffic'
import type { Mountain } from '../scene/world'
import type { Form } from './dynamics'

export const cameras=[
  ['chase','跟滑','贴近滑手，观察前方雪线'],
  ['eye','第一视角','头盔视角，看到板头与雪面'],
  ['edge','贴雪','从低机位看换刃和扬雪'],
  ['side','侧跟','侧后方看转体与抓板'],
  ['front','迎面','从前方回望滑手'],
  ['drone','俯拍','从高处预判弯道'],
  ['orbit','环绕','围绕滑手缓慢转动'],
] as const
export type CameraKey=typeof cameras[number][0]
export const cameraAt=(id:string|null)=>Math.max(0,cameras.findIndex(entry=>entry[0]===id))

const aim=new Vector3(), forward=new Vector3(), right=new Vector3(), old=new Vector3()
const shortest=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r))

export class RideLens {
  readonly rig:CameraRig
  private readonly world:Mountain
  private readonly indoor:boolean
  private width=1
  private height=1
  private yaw=0
  private grade=0
  private orbit=0
  private leadIn=0
  private cut=true
  private carry=false
  private current?:Guest
  private index=0
  private offset=0
  private zoom=1
  private frame?:{x:number;y:number;rise:number}
  radius=8

  constructor(world:Mountain) {
    this.world=world
    this.indoor=!!world.scene.getObjectByName('Hall_Trusses')
    this.rig=new CameraRig(world.snow,world.field)
  }
  get camera() { return this.rig.camera }
  get mode() { return cameras[this.index][0] }
  get name() { return cameras[this.index][1] }
  get eye() { return this.mode==='eye' }
  get number() { return this.index }
  get reduced() { return this.rig.reduced }
  /** The shared demo opens by the leading edge for two carved turns.
   * Release it on the first steering, camera, replay or route change. */
  startCarve() {
    if(this.mode==='chase' && !this.reduced)this.leadIn=7
  }
  endCarve() { this.leadIn=0 }
  get introducing(){return this.leadIn>0}
  set(n:number) {
    this.endCarve()
    this.index=((n%cameras.length)+cameras.length)%cameras.length
    this.cut=true
    this.zoom=1
    this.offset=this.orbit=0
    this.frame=undefined
    this.rig.eye(this.eye)
    this.rig.north()
    this.rig.cutToNext()
  }
  compose(zoom:number,degrees:number,rise:number,x:number,y:number) {
    this.frame={x,y,rise}
    this.zoom=zoom
    this.rotate(degrees*Math.PI/180)
    this.cut=true
  }
  rotate(angle:number) {
    this.endCarve()
    if (this.eye) this.rig.orbit(-angle,0)
    else this.offset+=angle
  }
  scale(k:number) {
    this.endCarve()
    if (this.eye) this.rig.zoom(k)
    else this.zoom=clamp(this.zoom*k,.68,2.45)
  }
  resize(w:number,h:number) {
    this.width=w
    this.height=h
    this.rig.resize(w,h)
    this.cut=true
  }
  reset(continuous=false) {
    this.endCarve()
    this.current=undefined
    this.carry=continuous
    this.cut=!continuous
  }

  update(guest:Guest,dt:number,form:Form,ready=false) {
    const lift=guest instanceof Carrier
    const g=guest as Rider
    if (this.current!==guest) {
      this.current=guest
      const framing=this.carry && this.eye?this.rig.framing.join(','):null
      this.rig.follow(guest)
      if (framing) this.rig.restoreFraming(framing)
      this.rig.cutToNext()
      this.cut=!this.carry
      this.carry=false
    }
    if (this.eye) {
      this.rig.update(dt,true)
      this.radius=this.rig.current.radius
      if (!lift) {
        const cam=this.camera
        cam.position.y-=form.tuck*.14+form.catch*.12+Math.abs(form.crash)*.62
        const h=this.world.field.at(cam.position.x,cam.position.z)
        cam.position.y=Math.max(h+.47,cam.position.y)
        cam.updateMatrixWorld(true)
      }
      this.cut=false
      return
    }
    const speed=lift?guest.speed:g.measuredSpeed
    const portrait=this.width<this.height
    const aspect=this.width/this.height
    const tall=clamp((.95-aspect)*2)
    const v=ease(speed/29)
    const s=this.cut||this.reduced?1:1-Math.exp(-dt*5.35)
    const heading=Math.atan2(guest.forward.x,guest.forward.z)
    const targetGrade=-guest.forward.y/Math.max(.32,Math.hypot(guest.forward.x,guest.forward.z))
    this.yaw+=shortest(heading-this.yaw)*s
    this.grade=mix(this.grade,clamp(targetGrade,lift?-.68:-.09,.8),s)
    this.cut=false
    forward.set(Math.sin(this.yaw),0,Math.cos(this.yaw))
    right.set(-forward.z,0,forward.x)
    let distance=6.1+.75*v, angle=lift?Math.PI-.22:0
    let rise=1.48+.51*v, fov=50+6*v, centre=.612
    if (lift) { distance=9.4; rise=1.08; centre=.525 }
    if (this.mode==='edge') {
      distance=lift?6.4:3.77
      rise=lift?-2.76:-.42
      angle=.43
      fov=58+7*v
      centre=.569
    } else if (this.mode==='side') {
      distance=lift?13:6.5
      rise=.92
      angle=-1.09
      centre=.575
    } else if (this.mode==='front') {
      distance=lift?12:5.67
      rise=.64
      angle=Math.PI-.13
      centre=.56
    } else if (this.mode==='drone') {
      distance=lift?37:20
      rise=lift?31:22
      angle=.14
      fov=42
      centre=.617
    } else if (this.mode==='orbit') {
      if (!this.reduced) this.orbit+=dt*.35
      distance=lift?12.6:6.64
      rise=1.26
      angle=this.orbit+.57
      centre=.574
      fov=46
    }
    const cam=this.camera
    if(lift && guest.lift.flight){
      distance=Math.max(distance,24)
      rise=Math.max(rise,5)
      if(this.mode==='chase')angle+=.97
    }
    if (!lift && this.mode==='chase') {
      if (portrait) {
        distance+=.48
        centre=this.height<710?.57:.58
      } else if (ready) {
        distance+=.85
        centre=this.height<570?.522:.573
      }
    }
    if(this.leadIn>0 && !lift){
      this.leadIn=Math.max(0,this.leadIn-dt)
      const u=ease(this.leadIn/4.25)
      const front=ease((this.leadIn-3.68)/2.9)
      angle=u*(2.1+1.95*front)
      distance=mix(distance,portrait?clamp(2.32/aspect,4.55,6.8):3.93,u)
      rise=mix(rise,.065+.7*front,u)
      fov=mix(fov,46,u)
      centre=mix(centre,portrait?.531:.516,u)
    }
    fov+=portrait?6+tall*6:0
    angle+=this.offset
    distance*=this.zoom
    if (this.indoor) distance=Math.min(11.5,distance)
    const behind=distance*Math.cos(angle)
    const side=distance*Math.sin(angle)
    const settle=lift?0:Math.abs(form.crash)*.47
    aim.copy(guest.pos)
    aim.y+=lift?-1.98:.84-settle
    const air=lift?0:g.air
    const pull=clamp(air*.04,0,.24)
    const point=cam.position
    point.copy(aim).addScaledVector(forward,-behind*(1+pull)).addScaledVector(right,side)
    point.y+=rise*this.zoom+behind*this.grade+settle-.19*air+(this.frame?.rise??0)
    if(this.leadIn>0 && !lift){
      // Follow the torso as the board banks, especially in a narrow viewport.
      old.crossVectors(g.direction,g.normal).normalize()
      aim.addScaledVector(old,-.41*Math.sin(g.roll)*ease(this.leadIn/4.5))
    }
    const field=this.world.field
    point.y=Math.max(field.at(point.x,point.z)+(this.mode==='edge'?.27:lift?.8:1.08),point.y)
    // Watch for convex terrain and halfpipe walls between the lens and rider.
    for (let i=1;i<9;i++) {
      const k=i/9
      old.lerpVectors(aim,point,k)
      const floor=field.at(old.x,old.z)+.21
      if (old.y<floor) point.y+=(floor-old.y)/k
    }
    if (this.indoor) point.y=Math.min(point.y,field.at(point.x,point.z)+11.5)
    this.radius=aim.distanceTo(point)
    cam.near=clamp(this.radius*.011,.058,.23)
    cam.fov=fov
    const cx=this.frame?.x??.5, cy=this.frame?.y??(centre-(portrait?.054:0))
    cam.setViewOffset(this.width,this.height,(.5-cx)*this.width,(.5-cy)*this.height,this.width,this.height)
    cam.lookAt(aim)
    if (!lift && !this.reduced && (this.mode==='chase'||this.mode==='edge')) {
      cam.rotateZ(clamp(g.roll,-.48,.48)*.053)
    }
    cam.updateMatrixWorld(true)
  }
}
