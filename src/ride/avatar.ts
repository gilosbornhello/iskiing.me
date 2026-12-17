import {
  CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3,
} from 'three'
import { clamp, mix } from '../scene/field'
import type { Rider } from '../scene/motion'
import type { Mountain } from '../scene/world'
import type { Form } from './dynamics'
import { Suit } from './kit'
import { poseSuit } from './rig'
import { RiderShadow } from './shadow'

const Y=new Vector3(0,1,0), q=new Quaternion(), mid=new Vector3(), unit=new Vector3(), size=new Vector3()

function shadow() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const c=canvas.getContext('2d')!
  const g=c.createRadialGradient(48,48,0,48,48,48)
  g.addColorStop(0,'#ffffff')
  g.addColorStop(.46,'#ffffffb3')
  g.addColorStop(1,'#ffffff00')
  c.fillStyle=g
  c.fillRect(0,0,96,96)
  return new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),new MeshBasicMaterial({
    color:0x244770,map:new CanvasTexture(canvas),transparent:true,depthWrite:false,side:DoubleSide,
    polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-1,
  }))
}

export class Avatar {
  readonly group=new Group()
  private readonly world:Mountain
  private readonly suit:Suit
  private readonly projection:RiderShadow
  private readonly contact=shadow()
  constructor(world:Mountain,withPonytail=false) {
    this.world=world
    this.suit=new Suit(world.night,withPonytail)
    this.projection=new RiderShadow(world)
    this.group.name='Local rider'
    this.contact.matrixAutoUpdate=false
    this.group.add(this.suit.mesh,this.contact,this.projection.mesh)
    world.scene.add(this.group)
  }

  draw(r:Rider|undefined,form:Form,suit:string,eye:boolean) {
    this.group.visible=!!r
    if (!r) return
    const night=this.world.night.value
    this.suit.wear(r.board,suit,eye)
    poseSuit(this.suit.pose,r,form,eye)
    const shadow=this.contact
    const distance=clamp(r.air/3.3)
    shadow.material.opacity=mix(.47,.28,night)*(1-distance)
    const scale=1-.38*distance
    const p=r.pos
    const y=r.height.at(p.x,p.z,p.y-r.air)
    const dx=r.height.at(p.x+.52,p.z,y)-r.height.at(p.x-.52,p.z,y)
    const dz=r.height.at(p.x,p.z+.52,y)-r.height.at(p.x,p.z-.52,y)
    unit.set(-dx,1.04,-dz).normalize()
    this.projection.update(this.suit.pose,r,y,unit)
    q.setFromUnitVectors(Y,unit)
    shadow.matrix.compose(mid.set(p.x,y+.035,p.z),q,size.set(1.32*scale,1,1.87*scale))
    shadow.matrixWorldNeedsUpdate=true
  }
}
