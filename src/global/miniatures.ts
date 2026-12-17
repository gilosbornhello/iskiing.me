import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { Mountain } from '../scene/world'

const jackets=[0xff4938,0xffd02e,0x1678ec,0x22c8ae,0xfa557d,0xf47c16]
const pants=[0x162e4d,0x223b63,0xf78938,0x2a3547,0x68264f,0x263565]
const helmets=[0xf8faff,0x1c457a,0xff4938,0xf8f2e9,0x221c38,0x223555]
const names=['Red','Gold','Blue','Mint','Board','Flame']
const iron=0x29465a, glass=0x305673, edge=0x162944
const color=new Color()

/** Tiny silhouettes for distant crowds. Use the close-up models' exact pivots,
 * colours and dimensions, so switching between levels leaves their poses intact. */
class Form {
  positions:number[]=[]
  indices:number[]=[]
  colors:number[]=[]

  block(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,dx=0,dz=0,taper=1){
    const base=this.positions.length/3
    color.setHex(hex)
    for(const k of [0,1])for(const i of [0,1,2,3]){
      const f=.5*(k?taper:1)
      this.positions.push(
        x+(k-.5)*dx+w*f*(i<2?-1:1),
        y+(k-.5)*h,
        z+(k-.5)*dz+d*f*(i===1||i===2?1:-1),
      )
      this.colors.push(color.r,color.g,color.b)
    }
    for(let a=0;a<4;a++){
      const b=(a+1)%4
      this.indices.push(base+a,base+b,base+a+4,base+a+4,base+b,base+b+4)
    }
    this.indices.push(base,base+2,base+1,base,base+3,base+2,base+4,base+5,base+6,base+4,base+6,base+7)
  }

  include(source:BufferGeometry){
    const points=source.getAttribute('position'), colors=source.getAttribute('color')
    const base=this.positions.length/3
    for(let i=0;i<points.count;i++){
      this.positions.push(points.getX(i),points.getY(i),points.getZ(i))
      this.colors.push(colors.getX(i),colors.getY(i),colors.getZ(i))
    }
    const index=source.index!.array
    for(let i=0;i<index.length;i++)this.indices.push(base+index[i])
  }

  finish(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

function upper(suit:number,board:boolean) {
  const form=new Form()
  const coat=jackets[suit]
  form.block(0,1.092,-.035,.46,.61,.36,coat,0,-.24,1.07)
  form.block(0,1.492,-.215,.30,.31,.32,helmets[suit])
  for(const side of [-1,1]){
    form.block(side*(board?.405:.343),1.105,-.20,.17,.348,.18,coat,side*(board?-.36:-.19),.24)
  }
  return form.finish()
}

function lower(suit:number,board:boolean){
  const form=new Form()
  if(board)form.block(0,.05,0,.30,.08,1.52,edge)
  for(const side of [-1,1]){
    const x=side*(board?.052:.158),z=side*(board?.25:.052)
    form.block(x,.466,z*.71,.18,.805,.226,pants[suit],-.28*x,-.68*z,1.13)
    if(!board)form.block(x,.05,z,.124,.08,1.78,edge)
  }
  return form.finish()
}

function cabin(name:string){
  const body=new Form()
  const pod=name==='Gondola'
  const width=pod?2.59:name.includes('Six')?3.4:name==='Training'?1.28:2.3
  const open=name==='Training'||name==='Chair'||name==='EmptyOpen'
  body.block(0,-.58,0,.145,1.27,.22,iron)
  if(pod){
    body.block(0,-2.11,0,width,1.96,1.94,glass,0,0,.95)
    body.block(0,-2.88,0,width+.04,.56,1.97,0xe87643)
    body.block(0,-1.076,0,width,.18,2,0xfff9ed)
  }else{
    body.block(0,-2.283,0,width,.27,.84,edge)
    body.block(0,-1.77,.254,width,1.02,.34,iron)
    if(!open)body.block(0,-1.57,-.12,width,.96,1.13,glass,0,.15,.9)
    if(!name.startsWith('Empty')){
      for(let i=0;i<3;i++)body.block((i-1)*width*.31,-2.142,-.506,width*.234,1.27,.45,jackets[i],0,.63)
    }
  }
  return body.finish()
}

// Standard chair eye offset from CameraRig. Surface passengers stand on the snow.
export const passengerHeight=3.24

export function equipTraffic(world:Mountain){
  const kits=world.kits
  for(let i=0;i<6;i++){
    kits.set('FarLegs'+i,lower(i,false))
    kits.set('FarUpper'+i,upper(i,false))
    kits.set('Far'+names[i]+'Legs',lower(i,true))
    kits.set('Far'+names[i]+'Upper',upper(i,true))
  }
  for(const kind of ['Gondola','Training','Six','Chair','Bubble','Empty','EmptyOpen','EmptySix']){
    kits.set('Far'+kind,cabin(kind))
  }
  kits.set('FarAerialUpper',kits.get('FarRedUpper')!)

  for(const prefix of ['','Far']){
    const skier=new Form()
    skier.include(kits.get(prefix+'Legs0')!)
    skier.include(kits.get(prefix+'Upper0')!)
    kits.set(prefix+'Surface',skier.finish().translate(0,-passengerHeight,0))
    const idle=new Form()
    idle.block(0,.06,0,.16,.07,.32,0x6596b8)
    kits.set(prefix+'SurfaceEmpty',idle.finish().translate(0,-passengerHeight,0))
  }
  const tips=kits.get('Legs0')!.clone().translate(0,-passengerHeight,0)
  const y=tips.getAttribute('position'),tris=tips.index!.array,inside:number[]=[]
  for(let i=0;i<tris.length;i+=3){
    const a=tris[i],b=tris[i+1],c=tris[i+2]
    if(Math.max(y.getY(a),y.getY(b),y.getY(c))<.17-passengerHeight)inside.push(a,b,c)
  }
  kits.set('SurfaceInside',tips.setIndex(inside))
  kits.set('SurfaceEmptyInside',kits.get('SurfaceEmpty')!)
}
