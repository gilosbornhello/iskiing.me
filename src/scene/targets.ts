import { Raycaster, Vector2, Vector3, type Matrix4, type PerspectiveCamera } from 'three'
import type { CameraRig } from './camera'
import type { Guest } from './traffic'
import type { Rider, Carrier } from './motion'

interface Capsule {subject:Guest,a:Vector3,b:Vector3,radius:number}
const pointer=new Vector2(),ray=new Raycaster(),near=new Vector3(),centre=new Vector3()
const hit=new Vector3(),offset=new Vector3()

/** Animated picking uses the actual joint transforms submitted for this frame,
 * with a small screen-space allowance for a fingertip or mouse pointer. */
export class Targets {
  private active=0
  private readonly pool:Capsule[]=[]
  clear(){this.active=0}

  private entry(g:Guest,r:number){
    const target=this.pool[this.active]??={subject:g,a:new Vector3(),b:new Vector3(),radius:0}
    this.active++
    target.subject=g
    target.radius=r
    return target
  }

  skier(g:Rider,size:number,feet:Matrix4,torso:Matrix4){
    if(size<.6)return
    const target=this.entry(g,size*.38)
    target.a.set(0,.18,0).applyMatrix4(feet)
    target.b.set(0,1.49,0).applyMatrix4(torso)
  }

  seat(g:Carrier,size:number,model:Matrix4){
    if(g.lift.id==='T'||g.progress>=g.lift.upEnd)return
    const half=g.cabin?.57:g.lift.seats*.25-.28
    const target=this.entry(g,size*(g.cabin?1.02:.72))
    target.a.set(-half,-2.06,0).applyMatrix4(model)
    target.b.set(half,-2.06,0).applyMatrix4(model)
  }

  near(x:number,y:number,width:number,height:number,cam:PerspectiveCamera,pixels:number,
    blocked:(position:number[])=>boolean){
    pointer.set(x/width*2-1,1-y/height*2)
    ray.setFromCamera(pointer,cam)
    const meter=2/(height*cam.projectionMatrix.elements[5])
    let best=Infinity,guest:Guest|null=null
    for(let i=0;i<this.active;i++){
      const {a,b,radius,subject}=this.pool[i]
      centre.addVectors(a,b).multiplyScalar(.5)
      offset.subVectors(centre,ray.ray.origin)
      const depth=offset.dot(ray.ray.direction)
      if(depth<=cam.near||depth>1300)continue
      const unit=meter*depth
      if(radius<unit*1.24)continue
      const d2=ray.ray.distanceSqToSegment(a,b,near,hit)
      const pad=radius+pixels*unit
      if(d2>pad*pad)continue
      // Prefer a direct hit on a nearer object over a padded hit behind it.
      const score=Math.max(0,Math.sqrt(d2)-radius)/unit+depth*.00092+d2/(pad*pad)*.29
      if(score>=best||blocked(hit.toArray()))continue
      best=score
      guest=subject
    }
    return guest
  }

  at(x:number,y:number,rig:CameraRig){
    if(rig.current.radius>815||rig.spinning||x<0||y<0)return null
    return this.near(x,y,innerWidth,innerHeight,rig.camera,
      matchMedia('(pointer:coarse)').matches?10:3.5,p=>rig.isOccluded(p))
  }
}
