import { isLift, type Item } from '../data/resorts'
import { Carrier, Rider } from '../scene/motion'
import { joining } from './overtake'
import { Traffic, type Guest } from '../scene/traffic'
import type { Mountain } from '../scene/world'

interface Bundle {
  minX:number
  minZ:number
  maxX:number
  maxZ:number
  rope:boolean
  members:Guest[]
  live:boolean
  parked:number
}

/** Game cameras stay close to one skier. Keep the active chair and possible
 * collisions on the 90 Hz clock, advance other nearby traffic once per draw,
 * and analytically catch up distant pistes as their bounds approach the eye.
 * All progress still follows the same rider and cable clocks as the atlas. */
export class RideTraffic extends Traffic {
  private readonly zones=new Map<Item,Bundle>()
  private readonly close=new Set<Guest>()
  readonly nearby:Rider[]=[]
  private rendered=0
  private cx=Infinity
  private cz=Infinity
  private checked=-Infinity
  private race=false

  constructor(world:Mountain) {
    super(world)
    for (const guest of this.guests) {
      const rope=guest instanceof Carrier
      const item=rope?guest.lift:guest.run
      let zone=this.zones.get(item)
      if (!zone) {
        let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity
        for (const [x,,z] of guest.path.points) {
          minX=Math.min(minX,x)
          maxX=Math.max(maxX,x)
          minZ=Math.min(minZ,z)
          maxZ=Math.max(maxZ,z)
        }
        zone={minX,minZ,maxX,maxZ,members:[],rope,live:true,parked:0}
        this.zones.set(item,zone)
      }
      zone.members.push(guest)
    }
  }

  private activate(zone:Bundle) {
    const dt=this.frameTime-zone.parked
    for (const guest of zone.members) {
      if (!zone.live && dt>0) guest.advance(dt)
      this.guests.push(guest)
    }
    zone.live=true
  }

  private recenter() {
    const p=this.hero!.pos
    this.cx=p.x
    this.cz=p.z
    this.guests.length=0
    for (const zone of this.zones.values()) {
      const dx=Math.max(0,zone.minX-p.x,p.x-zone.maxX)
      const dz=Math.max(0,zone.minZ-p.z,p.z-zone.maxZ)
      const radius=zone.rope?1590:860
      if ((zone.rope || !this.race) && dx*dx+dz*dz<radius**2) {
        this.activate(zone)
      } else if (zone.live) {
        zone.live=false
        zone.parked=this.frameTime
      }
    }
    this.colliders()
  }

  private colliders() {
    this.checked=this.frameTime
    this.close.clear()
    this.nearby.length=0
    if (this.race || !(this.hero instanceof Rider)) return
    const p=this.hero.pos
    for (const guest of this.guests) {
      if (!(guest instanceof Rider) || p.distanceToSquared(guest.pos)>60**2&&!joining(guest,p,1.85)) continue
      this.nearby.push(guest)
      this.close.add(guest)
    }
  }

  focus(race:boolean) {
    this.race=race
    this.recenter()
  }

  override follow(item:Item,progress?:number,chair=false) {
    this.flush()
    const zone=this.zones.get(item)
    if (isLift(item) && zone && !zone.live) this.activate(zone)
    return super.follow(item,progress,chair)
  }

  override advance(dt:number) {
    this.frameTime+=dt
    if (this.hero instanceof Carrier) this.hero.advance(dt)
    for (const rider of this.nearby) rider.advance(dt)
  }

  flush() {
    const delta=this.frameTime-this.rendered
    if (delta<=0 || !this.hero) return
    this.rendered=this.frameTime
    for (const g of this.guests) if (g!==this.hero && !this.close.has(g)) g.advance(delta)
    const p=this.hero.pos
    if ((p.x-this.cx)**2+(p.z-this.cz)**2>125**2) this.recenter()
    else if (this.frameTime-this.checked>.21) this.colliders()
  }
}
