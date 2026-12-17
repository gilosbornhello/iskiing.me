import { Vector3 } from 'three'
import { PipeSample, pipeSpeed } from './pipe'
import { type Atlas, type Run, type Lift, type Jump } from '../data/resorts'
import { Way, clamp, ease, loop, mix, tau, type HeightField } from './field'

export interface Position {
  pos: Vector3
  direction: Vector3
  forward: Vector3
  speed: number
  progress: number
  lap: number
}

const isCross=(run:Run)=>run.id==='SX'||run.variantOf==='SX'
export type Gear='auto'|'board'|'skis'
const deckKits=['Red','Gold','Blue','Mint','Board','Flame']
export function gearFrom(value:string|null):Gear {
  return value==='board'||value==='skis'?value:'auto'
}
export function riderCount(run:Run,path:Way) {
  if(run.guestCount!=null)return run.guestCount
  if(run.level==='park')return run.id==='HP'||run.id==='PGS'?2:run.id==='AE'?1:isCross(run)?4:3
  return Math.max(1,Math.round(path.length/156))
}
const velocity = {easy:5.3, intermediate:9.7, advanced:13.1, park:12.2}
const b=new Vector3(), c=new Vector3(), prev=new Vector3(), next=new Vector3()
const lip=new Vector3(),land=new Vector3()

/** 7A turns the energy gained on the in-run into speed on the table.
 * At the lip, the horizontal component must agree with the ballistic arc. */
function aerialSpeed(j:Jump,d:number,distance:number) {
  const vx=j.vx!, over=j.d+j.landing
  const angle=j.angleDeg!*Math.PI/180
  const launch=vx/Math.cos(angle)
  const entry=Math.hypot(launch,Math.sqrt(2*9.81*j.height))
  if(d<j.d-j.run)return Math.sqrt(mix(3.1**2,entry**2,clamp(d/j.inRun!)))
  if(d<j.d){
    const t=1+(d-j.d)/j.run
    const k=(Math.tan(angle)*j.run/j.height-1.2)/.4
    const raised=j.height*(.6*t*t+.4*t**k)
    const slope=j.height*(1.2*t+.4*k*t**(k-1))/j.run
    return Math.sqrt((entry**2-2*9.81*raised)/(1+slope*slope))
  }
  if(d<over)return vx
  // Compress on touchdown before the run-out flattens and the skier brakes.
  return mix(vx,14.7,ease((d-over)/4.6))*(1-.83*ease((d-over-10)/(distance-over-10)))
}

/** Time of passage for a shared piste. All skiers on it react to grade changes
 * at the same location. They keep their time gaps even across long idle runs. */
class RunClock {
  readonly time:Float64Array
  readonly duration:number
  private readonly step:number
  private readonly count:number
  constructor(path:Way,distance:number,speed:number,aerial?:Jump){
    const n=this.count=Math.max(2,Math.ceil(distance/(aerial?.025:2)))
    this.step=distance/n
    const dt=this.time=new Float64Array(n+1)
    for(let i=1;i<=n;i++){
      const mid=(i-.5)*this.step
      if(aerial){
        dt[i]=dt[i-1]+this.step/aerialSpeed(aerial,mid,distance)
        continue
      }
      path.get(mid-17,b)
      path.get(mid+17,c)
      const slope=(b.y-c.y)/Math.max(.01,b.distanceTo(c))
      const v=speed*clamp(.79+slope*.94,.76,1.24)
      dt[i]=dt[i-1]+this.step/v
    }
    this.duration=dt[n]
  }
  speed(p:number) {
    const i=Math.min(this.count-1,Math.floor(p*this.count))
    return this.step/(this.time[i+1]-this.time[i])
  }
  at(p:number) {
    const sample=p*this.count
    const i=Math.min(this.count-1,Math.floor(sample))
    return mix(this.time[i],this.time[i+1],sample-i)
  }
  after(p:number,dt:number){
    const times=this.time
    let t=this.at(p)+dt
    const laps=Math.floor(t/this.duration)
    t-=laps*this.duration
    let a=0,b=this.count
    while(b-a>1){
      const mid=(a+b)>>1
      if(times[mid]>t)b=mid
      else a=mid
    }
    return laps+(a+(t-times[a])/(times[b]-times[a]))/this.count
  }
}
const clocks=new WeakMap<Way,RunClock>()

/** Per-traverse carving and piste-specific motion. The reference path, not the render frame
 * rate, determines the turn phase, take-off, landing and camera bearing. */
export class Rider implements Position {
  readonly pos=new Vector3()
  readonly direction=new Vector3()
  readonly forward=new Vector3()
  readonly normal=new Vector3(0,1,0)
  readonly distance:number
  private readonly pipe=new PipeSample()
  private readonly clock?:RunClock
  measuredSpeed=0
  readonly defaultBoard:boolean
  private equipment:Gear='auto'
  get board(){return this.equipment==='auto'?this.defaultBoard:this.equipment==='board'}
  get lowerAsset(){return this.board?deckKits[this.suit]+'Legs':'Legs'+this.suit}
  get upperAsset(){return this.board?deckKits[this.suit]+'Upper':this.name==='AE'?'AerialUpper':'Upper'+this.suit}
  // Equipment is independent of the clock, race lane and trajectory. A switch
  // can happen in mid-air or during a pause, without reseeding the rider.
  equip(gear:Gear){this.equipment=gear}
  readonly suit:number
  readonly line:number
  readonly name:string
  readonly maxSpeed:number
  readonly rate:number
  readonly turn:number
  readonly width:number
  readonly cross:boolean
  readonly jumpList:Jump[]
  readonly height:HeightField
  readonly path:Way
  readonly run:Run
  readonly seed:number
  readonly plan:number
  progress:number
  speed:number
  roll=0
  spin=0
  flip=0
  air=0
  phase=0
  lap=0
  constructor(run:Run, path:Way, n:number, count:number, field:HeightField, atlas:Atlas) {
    this.path=path
    this.run=run
    this.name=run.id
    this.height=field
    this.seed=loop((run.id.charCodeAt(0)*.51+(run.id.charCodeAt(1)||0)*.126+n*.382))
    this.line=n-(count-1)*.5
    this.distance=path.length-(run.stopBefore||0)
    this.cross=isCross(run)
    this.defaultBoard=run.id==='SBX'||run.id==='HP'||run.id==='PGS'||(run.id==='SS'&&n%2===0)
    this.suit=run.id==='SBX'?[4,1,2,3][n]:this.defaultBoard?(this.name!=='HP'&&this.line>0?2:4):
      run.id==='AE'?0:(n+(run.id.charCodeAt(1)||0))%6
    this.jumpList=atlas.jumps.filter(j=>j.route===run.id)
    this.plan=atlas.pipePlan
    this.turn=run.id==='MO'||run.id==='ZP'?9.82:this.cross?39:(run.level==='easy'?49:82)+this.seed*24
    const safeWidth=run.id==='5A'||run.id==='22E'?4.6:run.id==='6E'?2.4:run.id==='MO'||run.id==='ZP'?1.05:this.cross?1.24:run.id==='AE'?0:run.level==='park'?3.8:11
    this.width=Math.min(safeWidth,run.corridor*(.127+.10*this.seed))
    this.maxSpeed=run.id==='AE'?aerialSpeed(this.jumpList[0],this.jumpList[0].d-this.jumpList[0].run,this.distance):run.id==='HP'?pipeSpeed(this.plan):run.id==='MO'?9.2:run.id==='SS'?this.distance/40:run.id==='PGS'?this.distance*26/1200:this.cross?this.distance/80:velocity[run.level]*(.95+.10*loop(run.id.charCodeAt(0)*.427+(run.id.charCodeAt(1)||0)*.319))
    if(run.level!=='park'||run.id==='AE'){
      this.clock=clocks.get(path)??new RunClock(path,this.distance,this.maxSpeed,run.id==='AE'?this.jumpList[0]:undefined)
      clocks.set(path,this.clock)
    }
    this.rate=run.timing?.rate??1
    this.speed=this.maxSpeed
    this.progress=run.timing?.start[n]??(run.id==='PGS'?.146+n*.003:this.cross?(run.id==='SX'?.112:.612)+n*.008:loop((n+.32+this.seed*.4)/count))
    this.pose()
  }

  /** Only the interior 26 flags are turns. The first and last mark
   * entry and exit, so the board keeps its line beyond both gates. */
  private gateTurn(d:number){
    const g=this.run.gates!
    return Math.cos(clamp((d/this.distance-g.first)/(g.last-g.first))*Math.PI*(g.count-1))
  }

  private surface(d:number,out:Vector3) {
    const s=this.path.get(d,out)
    this.path.get(d-3,b)
    this.path.get(d+3,c)
    const dx=c.x-b.x, dz=c.z-b.z, den=Math.max(.01,Math.hypot(dx,dz))
    const turn=tau*(d/this.turn+this.seed)
    let offset=this.width*(Math.sin(turn)*.79+.21*Math.sin(.38*turn))
    const id=this.run.id
    if(this.run.gates){
      const g=this.run.gates
      offset=(this.line<0?g.lane:-g.lane)+this.gateTurn(d)*(g.offset+1.65)
    }else if(this.cross){
      offset+=this.line*4.3
    }else{
      const fade=Math.max(17,this.width*3.5)
      offset*=ease(d/fade)*ease((this.distance-d)/fade)
    }
    if (this.run.passages) for(const [a,b,bias,scale,width] of this.run.passages) {
      const k=ease(1+Math.min(d-a,b-d)/width)
      offset=mix(offset,bias+offset*scale,k)
    }
    if (id==='HP') {
      this.pipe.sample(d,this.plan)
      offset=this.pipe.offset
      // The last five centimetres at the lip are near vertical. Follow the analytic
      // circle there, instead of differentiating a compressed vertical triangle.
      s.y=this.height.at(s.x,s.z,s.y)+this.pipe.height
    }
    s.x+=dz/den*offset
    s.z-=dx/den*offset
    if(id!=='HP')s.y=this.height.at(s.x,s.z,s.y)
    return s
  }

  private pathPoint(d:number,out:Vector3,record=false) {
    this.surface(d,out)
    let altitude=0, fraction=0, spin=0, flip=0
    if(this.name==='HP') {
      altitude=this.pipe.air
      spin=this.pipe.spin
      if(record){
        const a=this.pipe.angle, g=Math.cos(a), side=Math.sin(a)
        const dx=c.x-b.x, dz=c.z-b.z, len=Math.max(1e-6,Math.hypot(dx,dz))
        this.normal.set((.325*dx*g-dz*side)/len,g,(.325*dz*g+dx*side)/len).normalize()
      }
    } else {
      for (const jump of this.jumpList) {
        if (d<jump.d || d>jump.d+jump.landing) continue
        this.surface(jump.d,lip)
        this.surface(jump.d+jump.landing,land)
        fraction=clamp((d-jump.d)/jump.landing)
        const time=jump.landing/(jump.vx??this.maxSpeed)
        const arc=4.905*time*time*fraction*(1-fraction)
        altitude=Math.max(0,mix(lip.y,land.y,fraction)+arc-out.y)
        if(this.name==='AE') flip=tau*2*ease(fraction)
        if(this.name==='SS') spin=tau*ease(fraction)
      }
    }
    if(record){this.air=altitude;this.spin=spin;this.flip=flip}
    out.y+=altitude+.072
    return out
  }

  pose() {
    const d=this.progress*this.distance
    if(this.clock)this.speed=this.clock.speed(this.progress)*this.rate
    this.pathPoint(d,this.pos,true)
    const step=this.name==='HP'?.51:this.name==='AE'?.19:1.12
    this.pathPoint(Math.max(0,d-step),prev)
    this.pathPoint(Math.min(this.distance,d+step),next)
    this.direction.subVectors(next,prev)
    this.measuredSpeed=this.speed*this.direction.length()/(Math.min(this.distance,d+step)-Math.max(0,d-step))
    this.direction.normalize()
    // Set the edges parallel to the landing hill a fraction before touchdown.
    // The body continues to travel on the ballistic path throughout the catch.
    for(const j of this.jumpList){
      const touch=j.d+j.landing
      const lead=.29*(j.vx??this.maxSpeed)
      if(d<=touch-lead||d>=touch+step)continue
      const k=d<touch?ease((d-touch+lead)/lead):1-ease((d-touch)/step)
      this.surface(touch-.76,prev)
      this.surface(touch+.76,next)
      const pitch=(next.y-prev.y)/Math.max(.05,Math.hypot(next.x-prev.x,next.z-prev.z))
      this.direction.y=mix(this.direction.y,pitch*Math.hypot(this.direction.x,this.direction.z),k)
      this.direction.normalize()
    }
    this.path.get(d-12,prev)
    this.path.get(d+28,next)
    this.forward.subVectors(next,prev).normalize()
    this.phase=tau*(d/this.turn+this.seed)
    if(this.name==='HP'){
      this.roll=0
    } else {
      this.roll=-Math.sin(this.phase)*(this.run.level==='easy'?.16:.29)*this.width/7.5
      if(this.run.gates)this.roll=-.32*this.gateTurn(d)
      if(this.cross){
        // Lean towards the centre of the turn. The contact normal already
        // includes the banking sculpted into the outside of the bend.
        this.path.get(d,b)
        this.path.get(d+12,c)
        const ax=b.x-prev.x,az=b.z-prev.z,bx=c.x-b.x,bz=c.z-b.z
        const curve=2*(az*bx-ax*bz)/Math.max(1,Math.hypot(ax,az)*Math.hypot(bx,bz)*Math.hypot(ax+bx,az+bz))
        this.roll+=.58*Math.atan(curve*this.speed*this.speed/9.81)
      }
      if(this.air>.24)this.roll*=1-ease(this.air)
      if(this.air>.24)this.normal.set(0,1,0)
      else {
        const {x,z}=this.pos, y=this.pos.y-.072-this.air
        this.normal.set(y-this.height.at(x+.91,z,y),.91,y-this.height.at(x,z+.91,y)).normalize()
      }
    }
    return this
  }

  /** Seconds to pass a given point, allowing a seek to retain crossing slots. */
  timeAt(p:number) {
    return (this.clock?this.clock.at(p):p*this.distance/this.maxSpeed)/this.rate
  }

  shift(dt:number,recordLap=false) {
    const p=this.clock?this.clock.after(this.progress,dt*this.rate):this.progress+this.speed*dt/this.distance
    if(recordLap)this.lap+=Math.floor(p)
    this.progress=loop(p)
    this.pose()
  }

  advance(dt:number) {
    if(dt>0)this.shift(dt,true)
  }
}

export class Carrier implements Position {
  readonly pos=new Vector3()
  readonly direction=new Vector3()
  readonly forward=new Vector3()
  readonly path:Way
  readonly lift:Lift
  readonly cabin:boolean
  readonly speed:number
  lap=0
  progress:number

  constructor(lift:Lift,path:Way,i:number) {
    this.lift=lift
    this.path=path
    this.progress=i/lift.count
    this.speed=lift.cabinSpeed
    this.cabin=lift.gondola===true || (lift.type==='mixed' && i%2===0)
    this.advance(0)
  }

  get fraction() {return clamp(this.progress/this.lift.upEnd)}
  get seatX(){return this.cabin?-.335:(1-(this.lift.seats-1)*.5)*.5}
  get asset() {
    if (this.lift.flight) return 'Helicopter'
    if (this.lift.surface) return this.progress<this.lift.upEnd+.003?'Surface':'SurfaceEmpty'
    if (this.cabin) return 'Gondola'
    const loaded=this.progress<this.lift.upEnd+.003
    if (this.lift.seats===2) return 'Training'
    if (this.lift.seats===6) return loaded?'Six':'EmptySix'
    if (this.lift.type==='bubble') return loaded?'Bubble':'Empty'
    return loaded?'Chair':'EmptyOpen'
  }

  advance(dt:number) {
    this.progress+=dt*this.speed/this.path.length
    if(this.progress>=1) {this.lap+=Math.floor(this.progress);this.progress=loop(this.progress)}
    const d=this.progress*this.path.length
    this.path.get(d,this.pos)
    this.path.get(loop((d-1.15)/this.path.length)*this.path.length,prev)
    this.path.get(loop((d+1.15)/this.path.length)*this.path.length,next)
    this.forward.subVectors(next,prev).normalize()
    this.direction.copy(this.forward).setY(0).normalize()
  }
}
