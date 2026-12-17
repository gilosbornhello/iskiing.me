import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Quaternion, SphereGeometry, Vector3 } from 'three'
import type { Mountain } from '../scene/world'

type Coords=[number,number,number]
const pearl=0xf8f4df, red=0xf44c19, dark=0x132334, steel=0x61758a, glass=0x174666, light=0x57afc6

/** Small single-engine mountain helicopter. Units are metres. Local -Z is the
 * nose, the rotor mast is the origin and the two rotors are separate batches. */
class Parts{
  p:number[]=[]
  c:number[]=[]
  i:number[]=[]
  add(g:BufferGeometry,tint:number,at:Coords){
    g.translate(...at)
    const a=g.getAttribute('position'),n=this.p.length/3,color=new Color(tint)
    for(let j=0;j<a.count;j++){
      this.p.push(a.getX(j),a.getY(j),a.getZ(j))
      this.c.push(color.r,color.g,color.b)
    }
    for(const id of g.index!.array)this.i.push(n+id)
    g.dispose()
  }
  body(at:Coords,size:Coords,tint:number){
    this.add(new SphereGeometry(1,20,14).scale(...size),tint,at)
  }
  box(at:Coords,size:Coords,tint:number,slope=0,yaw=0){
    this.add(new BoxGeometry(...size).rotateX(slope).rotateY(yaw),tint,at)
  }
  tube(a:Coords,b:Coords,r:number,tint:number,end=r){
    const delta=new Vector3(...b).sub(new Vector3(...a))
    const g=new CylinderGeometry(end,r,delta.length(),10)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.normalize()))
    this.add(g,tint,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2])
  }
  finish(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new Float32BufferAttribute(this.c,3))
    g.setIndex(this.i)
    g.computeVertexNormals()
    return g
  }
}

export function equipAircraft(world:Mountain){
  const hull=new Parts()
  hull.body([0,-1.66,-.27],[1.1,1,2.41],pearl)
  hull.body([0,-1.91,-.46],[1.13,.83,2.24],red)
  hull.body([0,-1.57,-1.2],[1.09,.85,1.61],glass)
  hull.body([0,-.96,.16],[.8,.48,1.78],red)
  hull.tube([0,-.89,-1.98],[0,-1.7,-2.82],.052,pearl)
  hull.tube([0,-1.69,-2.82],[0,-2.53,-1.99],.05,red)
  hull.tube([0,-.61,.11],[0,.02,0],.13,steel)
  hull.tube([0,-1.54,1.04],[0,-.98,7.01],.55,red,.119)
  hull.box([0,-.78,6.7],[.12,2.28,.57],red,.36)
  hull.box([0,.13,7.04],[.128,.23,.59],pearl,.36)
  hull.box([0,-1.12,5.08],[2.31,.088,.48],pearl,.04)
  hull.tube([-.17,-1,6.79],[.32,-1,6.79],.113,steel)
  for(const sign of [-1,1]){
    hull.body([sign*.99,-1.53,.21],[.137,.51,.73],glass)
    hull.tube([sign*.58,-.98,1.11],[sign*.58,-.89,1.85],.205,steel)
    hull.tube([sign*.58,-.98,1.11],[sign*.58,-.88,1.89],.17,dark)
    hull.tube([sign*.84,-.98,-1.03],[sign*1.16,-2.2,-1.11],.048,pearl)
    hull.tube([sign*.2,-.88,-1.94],[sign*.92,-1.14,-1.82],.037,light)
    for(const z of [-1.15,.76]){
      hull.tube([sign*.6,-2.47,z],[sign*1.05,-3.05,z],.057,dark)
    }
    hull.tube([sign*1.05,-3.05,-2.08],[sign*1.05,-3.05,1.86],.079,dark)
    hull.tube([sign*1.05,-3.05,-2.08],[sign*1.05,-2.82,-2.53],.079,steel)
    hull.box([sign*.441,-1.82,1.61],[.034,.27,.55],pearl)
    hull.body([sign*.84,-2.33,-1.41],[.14,.13,.2],0xffeea5)
  }
  const main=new Parts(),tail=new Parts(),inside=new Parts()
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3
    main.box([Math.sin(a)*2.84,.042,Math.cos(a)*2.84],[.234,.037,5.3],dark,0,a)
    main.box([Math.sin(a)*5.37,.042,Math.cos(a)*5.37],[.243,.045,.29],0xffb746,0,a)
  }
  main.body([0,.03,0],[.36,.14,.36],steel)
  tail.box([0,0,0],[.057,2.01,.17],dark)
  for(const k of [-1,1])tail.box([0,.875*k,0],[.065,.23,.19],pearl)
  // The cockpit faces downhill scenery through a broad open windshield.
  inside.box([0,-2.49,-1.51],[2.1,.45,.42],dark,-.18)
  inside.box([0,-2.413,-1.28],[.49,.25,.1],steel)
  inside.box([0,-2.396,-1.213],[.41,.19,.025],glass)
  inside.box([0,-.823,-.16],[2.7,.26,2.34],dark)
  for(const k of [-1,1]){
    inside.tube([1.12*k,-2.73,-1.41],[.93*k,-.81,-1.13],.062,dark)
    inside.tube([1.02*k,-2.6,-1.23],[1.12*k,-2.25,1.38],.064,steel)
    inside.box([1.1*k,-2.56,.05],[.17,.59,2.87],red)
  }
  for(const [name,part] of Object.entries({Helicopter:hull,Rotor:main,TailRotor:tail,FlightInside:inside})){
    world.kits.set(name,part.finish())
  }
}
