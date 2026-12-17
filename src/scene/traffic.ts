import { Frustum, Sphere, InstancedMesh, MeshBasicMaterial, PlaneGeometry, Matrix4, Quaternion, Vector3,
  CanvasTexture, DoubleSide, DynamicDrawUsage, type Camera, type BufferGeometry,
  type Material } from 'three'
import { isLift, type Item } from '../data/resorts'
import { Way, clamp, ease, loop, mix } from './field'
import { Rider, Carrier, riderCount, type Gear } from './motion'
import { stance } from './pose'
import { Targets } from './targets'
import { publishInstances } from './instances'
import type { Mountain } from './world'

const X = new Vector3(1,0,0), Y = new Vector3(0,1,0), Z = new Vector3(0,0,1)
const scale=new Vector3(), pos=new Vector3(), right=new Vector3(), back=new Vector3()
const q=new Quaternion(), temp=new Quaternion()
const matrix=new Matrix4(), upper=new Matrix4()

function contactTexture() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')!
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
  gradient.addColorStop(0,'#172f50bd')
  gradient.addColorStop(.5,'#25436870')
  gradient.addColorStop(1,'#27446700')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,64,64)
  return new CanvasTexture(canvas)
}

// Conservative bounds in site metres. Include the ground contact and the
// enlarged overview silhouette, even in the air or above a steep slope.
export const guestBounds={rider:44,carrier:96} as const
export type Guest=Carrier|Rider
export class Traffic {
  readonly targets=new Targets()
  readonly riders:Rider[]=[]
  readonly carriers:Carrier[]=[]
  readonly guests:Guest[]=[]
  private readonly batches = new Map<string,InstancedMesh>()
  private readonly world:Mountain
  private readonly view=new Frustum()
  private readonly bounds=new Sphere()
  exact=false
  eyeView=false
  private subject:Guest|null=null
  private preference:Gear='auto'
  get hero(){return this.subject}
  set hero(next:Guest|null){
    if(this.subject===next)return
    if(this.preference!=='auto')this.dress('auto')
    this.subject=next
    if(this.preference!=='auto')this.dress(this.preference)
  }
  get gear(){return this.preference}
  set gear(value:Gear){
    if(value===this.preference)return
    this.preference=value
    this.dress(value)
  }
  private dress(value:Gear){
    const hero=this.subject
    if(!(hero instanceof Rider))return
    // A race is filmed as one group. Change both PGS lanes or all four
    // cross racers together. Leave independent skiers on the hill alone.
    if(hero.cross||hero.run.gates){
      for(const r of this.riders)if(r.run===hero.run)r.equip(value)
    }else hero.equip(value)
  }
  frameTime=0
  showTracks=true

  constructor(world:Mountain) {
    this.world=world
    const {atlas,field}=world
    for(const run of atlas.routes) {
      const path=new Way(run.points)
      const count=riderCount(run,path)
      for(let j=0;j<count;j++) this.riders.push(new Rider(run,path,j,count,field,atlas))
    }
    for(const lift of atlas.lifts) {
      const path=new Way(lift.loop,true)
      for(let j=0;j<lift.count;j++) this.carriers.push(new Carrier(lift,path,j))
    }
    this.guests=[...this.riders,...this.carriers]
    this.create('Footprints',new PlaneGeometry(1,1).rotateX(-Math.PI/2),new MeshBasicMaterial({
      map:contactTexture(),transparent:true,depthWrite:false,side:DoubleSide,opacity:.70,polygonOffset:true,
      polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    }))
  }

  private create(name:string,geometry:BufferGeometry,material:Material) {
    // The active neighbourhood changes at each fork. Reserve room for all
    // guests even if the first ride starts with a much smaller visible subset.
    const batch=new InstancedMesh(geometry,material,this.riders.length+this.carriers.length+1)
    batch.name=name
    batch.frustumCulled=false
    batch.count=0
    batch.instanceMatrix.setUsage(DynamicDrawUsage)
    this.batches.set(name,batch)
    this.world.scene.add(batch)
    return batch
  }

  private stamp(name:string,m:Matrix4) {
    const batch=this.batches.get(name)??this.create(name,this.world.kits.get(name)!,this.world.figures)
    batch.setMatrixAt(batch.count++,m)
  }

  follow(item:Item,progress?:number,chair=false) {
    const target = progress ?? (item.id==='HP'?.085:item.id==='SS'?.22:.115)
    let closest:Guest|null=null, error=Infinity
    for (const guest of this.guests) {
      let t=guest.progress
      if(isLift(item)){
        if(!(guest instanceof Carrier) || guest.lift.id!==item.id || t>item.upEnd || (item.type==='mixed'&&guest.cabin===chair)) continue
        t=guest.fraction
      } else if(!(guest instanceof Rider) || guest.name!==item.id) continue
      // Anchor the camera behind the whole group at a cross start.
      if(guest instanceof Rider&&guest.cross&&guest.line> -1)continue
      if(Math.abs(t-target)<error){closest=guest;error=Math.abs(t-target)}
    }
    // Sparse tows and simulated flights may briefly have every vehicle
    // on the return side. Rephase the whole line before placing the camera.
    if(!closest&&isLift(item)){
      closest=this.carriers.find(c=>c.lift===item&&(item.type!=='mixed'||c.cabin!==chair))??null
      if(closest)progress=target
    }
    this.hero=closest
    if (progress!==undefined || (closest instanceof Rider && closest.progress>.5)) this.seek(target)
    return this.hero
  }

  seek(t:number) {
    const hero=this.hero
    if(!hero) return
    // Shift the entire haul rope so scrubbing never doubles up adjacent seats.
    if(hero instanceof Carrier) {
      const delta=clamp(t,.0001,.9999)*hero.lift.upEnd-hero.progress
      for(const c of this.carriers) if(c.lift===hero.lift) {
        c.progress=loop(c.progress+delta)
        c.advance(0)
      }
    } else {
      const seconds=hero.timeAt(clamp(t,.0001,.9999))-hero.timeAt(hero.progress)
      // All pistes share the same timeline, including forks that meet downstream.
      for(const rider of this.riders)rider.shift(seconds)
    }
  }

  advance(dt:number) {
    this.frameTime+=dt
    for(const g of this.guests) g.advance(dt)
  }

  /** Project an ellipse onto the local tangent plane. The gradient prevents
   * the uphill half of a moving shadow from disappearing into the slope. */
  private shadowAt(width:number,depth:number,range:number) {
    const field=this.world.field
    const h=field.at(pos.x,pos.z,-99)
    if(h<0)return
    pos.y=h+clamp(range*.00036,.064,.6)
    back.set(.82,0,-.574)
    right.set(-.574,0,-.82)
    if(range<860) {
      const dx=.44*width,dz=.44*depth
      right.y=(field.at(pos.x+dx*right.x,pos.z+dx*right.z,h)-field.at(pos.x-dx*right.x,pos.z-dx*right.z,h))/(2*dx)
      back.y=(field.at(pos.x+dz*back.x,pos.z+dz*back.z,h)-field.at(pos.x-dz*back.x,pos.z-dz*back.z,h))/(2*dz)
    }
    matrix.makeBasis(right.multiplyScalar(width),Y,back.multiplyScalar(depth)).setPosition(pos)
    this.stamp('Footprints',matrix)
  }

  // Use the actual upturned nose(s) of the Blender model in helmet view.
  // Bindings and legs stay out of the stabilised lens.
  private tips(source:string){
    const key='Tips_'+source
    if(!this.world.kits.has(key)){
      const mesh=this.world.kits.get(source)!.clone()
      const vertices=mesh.getAttribute('position'),tri=mesh.index!.array
      const keep=[]
      const front=source.startsWith('Legs')?-.29:-.41
      for(let i=0;i<tri.length;i+=3){
        const a=tri[i],b=tri[i+1],c=tri[i+2]
        if(Math.max(vertices.getY(a),vertices.getY(b),vertices.getY(c))<.17
          && Math.min(vertices.getZ(a),vertices.getZ(b),vertices.getZ(c))<front)keep.push(a,b,c)
      }
      this.world.kits.set(key,mesh.setIndex(keep))
    }
    this.stamp(key,matrix)
  }

  private drawRider(r:Rider,distance:number) {
    const isHero=this.hero===r
    if(!isHero && this.hero instanceof Rider){
      // While watching a race, reserve its shared slope for competitors.
      const id=this.hero.name
      if(id==='PGS'&&(r.name==='6C'||r.name==='6B')||
         id==='SS'&&r.name==='6D'||this.hero.cross&&(r.name==='6A'||r.cross&&r.name!==id))return
    }
    let zoom=this.exact?1:1+3.7*ease((distance-64)/580)+5.6*ease((distance-630)/2450)
    if (isHero && distance<155) zoom=1
    const shrink=ease(Math.min(r.progress,1-r.progress)*r.distance/10)
    const size=Math.max(.005,zoom*(isHero?1:shrink))
    stance(r,size,matrix,upper)
    if(!this.hero&&distance<1300)this.targets.skier(r,size,matrix,upper)
    const inside=isHero&&this.eyeView
    if(!inside){
      const prefix=!isHero&&distance>510&&this.world.kits.has('FarLegs0')?'Far':''
      this.stamp(prefix+r.lowerAsset,matrix)
      this.stamp(prefix+r.upperAsset,upper)
    }else if(r.name!=='AE')this.tips(r.lowerAsset)
    const shadow=size*(1-.65*clamp(r.air*.13))
    pos.copy(r.pos)
    pos.x+=size*.46
    pos.z-=size*.32
    this.shadowAt(shadow*1.28,shadow*2.66,distance)
  }

  private drawCarrier(c:Carrier,distance:number) {
    const spanLimit=c.lift.seats===6?2.54:3.4
    let size=this.exact||c.lift.surface?1:1+(spanLimit-1)*ease((distance-80)/578)
    if(size>1){
      const clearance=c.pos.y-this.world.field.at(c.pos.x,c.pos.z)
      const endDistance=Math.min(c.progress,Math.abs(c.progress-c.lift.upEnd),1-c.progress)*c.path.length
      size=clamp(1+(size-1)*ease((endDistance-26)/32),1,Math.max(1,(clearance-.51)/3.19))
    }
    const yaw=Math.atan2(-c.direction.x,-c.direction.z)
    q.setFromAxisAngle(Y,yaw)
    const breeze=.013*Math.sin(this.frameTime*1.4+c.progress*99)
    q.multiply(temp.setFromAxisAngle(Z,breeze))
    matrix.compose(c.pos,q,scale.setScalar(size))
    if(!this.hero&&distance<1300)this.targets.seat(c,size,matrix)
    if(c.lift.flight){
      if(this.eyeView&&this.hero===c)this.stamp('FlightInside',matrix)
      else{
        this.stamp('Helicopter',matrix)
        temp.setFromAxisAngle(Y,this.frameTime*36)
        upper.makeRotationFromQuaternion(temp).premultiply(matrix)
        this.stamp('Rotor',upper)
        upper.makeRotationAxis(X,this.frameTime*92).setPosition(.32,-1,6.79).premultiply(matrix)
        this.stamp('TailRotor',upper)
      }
      if(distance<900){
        pos.copy(c.pos)
        this.shadowAt(size*7,size*11,distance)
      }
      return
    }
    if(this.hero===c&&!c.lift.surface)this.world.prepareCabins?.()
    if(this.eyeView&&this.hero===c){
      const interior=c.cabin?'CabinInside':c.asset+'Inside'
      if(this.world.kits.has(interior))this.stamp(interior,matrix)
    }else {
      const prefix=this.hero!==c&&distance>590&&this.world.kits.has('FarGondola')?'Far':''
      this.stamp(prefix+c.asset,matrix)
    }
    if(distance>950) return
    pos.copy(c.pos)
    pos.x+=7
    pos.z-=5
    this.shadowAt(size*3.68,size*4.65,distance)
  }

  draw(camera:Camera) {
    this.targets.clear()
    for (const m of this.batches.values()) m.count=0
    // Simulate the full mountain. Skip off-screen poses and instance uploads
    // only after updating the camera. Keep generous margins for enlarged
    // figures, suspended carriers, moving ground shadows and touch targets.
    this.view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const g of this.guests) {
      if(g!==this.hero && !this.view.intersectsSphere(this.bounds.set(g.pos,g instanceof Carrier?guestBounds.carrier:guestBounds.rider)))continue
      const distance=camera.position.distanceTo(g.pos)
      if(g instanceof Carrier)this.drawCarrier(g,distance)
      else this.drawRider(g,distance)
    }
    for(const m of this.batches.values())publishInstances(m)
    const prints=this.batches.get('Footprints')!
    ;(prints.material as MeshBasicMaterial).opacity=mix(.85,.44,this.world.night.value)
  }
}
