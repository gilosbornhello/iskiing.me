import {
  BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3,
} from 'three'

/** All pieces of the local skier share one draw call. Each piece is modelled
 * in its own joint's frame in metres. Skinning runs on the GPU while the
 * elbow, knee and pole contacts are solved on the CPU. */
export enum Joint {
  Deck, BootL, BootR, ShinL, ShinR, ThighL, ThighR, Belt, Torso, Head,
  ArmL, ArmR, SleeveL, SleeveR, HandL, HandR, PoleL, PoleR, Ponytail, count,
}

export type XYZ=[x:number,y:number,z:number]
export type Ring=[y:number,rx:number,rz:number,z?:number,x?:number]
type Tint=number|((u:number,v:number,i:number,j:number)=>number)
type Point=(u:number,v:number,i:number,j:number)=>XYZ
const tau=2*Math.PI
const tint=new Color()
const sphere=(t:number,power:number)=>Math.sign(t)*Math.pow(Math.abs(t),power)

export const midnight=0x0b1729, boot=0x152639, webbing=0x253853, panel=0x334c64, cuff=0x476384
export const white=0xeffaff, pearl=0xc6dbea, ice=0x7eceda, steel=0x748ea8
export const visor=0x1000000

export class Pattern {
  private readonly positions:number[]=[]
  private readonly colours:number[]=[]
  private readonly skins:number[]=[]
  private readonly tags:number[]=[]
  private readonly weights:number[]=[]
  private readonly triangles:number[]=[]
  joint=Joint.Deck
  get count() {return this.triangles.length}

  private point(p:XYZ,hue:number) {
    this.positions.push(...p)
    this.skins.push(this.joint,0,0,0)
    this.weights.push(1,0,0,0)
    // Negative colours are a multiple of the selected fabric dye. A custom
    // attribute keeps wardrobe changes cheap, without rebuilding buffers.
    if (hue<0) {
      this.tags.push(1)
      this.colours.push(-hue,-hue,-hue)
    } else {
      this.tags.push(hue===visor?2:0)
      tint.setHex(hue&0xffffff)
      this.colours.push(tint.r,tint.g,tint.b)
    }
  }

  surface(nx:number,ny:number,f:Point,c:Tint,wrap=false) {
    const begin=this.positions.length/3, stride=wrap?nx:nx+1
    for (let j=0;j<=ny;j++) for (let i=0;i<stride;i++) {
      const u=i/nx,v=j/ny
      const colour=typeof c==='number'?c:c(u,v,i,j)
      this.point(f(u,v,i,j),colour)
      if (!j || i>=nx) continue
      const a=begin+j*stride+i, b=begin+j*stride+(i+1)%stride
      this.triangles.push(a-stride,a,b-stride,b-stride,a,b)
    }
  }

  rings(rows:Ring[],c:Tint,n=18,power=1) {
    this.surface(n,rows.length-1,(u,_v,_i,j)=>{
      const [y,rx,rz,z=0,x=0]=rows[j]
      return [x+sphere(Math.sin(tau*u),power)*rx,y,z-sphere(Math.cos(tau*u),power)*rz]
    },c,true)
  }

  oval([x,y,z]:XYZ,[rx,ry,rz]:XYZ,c:Tint,n=12,m=7,power=1) {
    this.surface(n,m,(u,v)=>{
      const theta=u*tau, phi=(v-.5)*Math.PI
      const k=sphere(Math.cos(phi),power)
      return [x+rx*sphere(Math.sin(theta),power)*k,y+ry*sphere(Math.sin(phi),power),
        z-rz*sphere(Math.cos(theta),power)*k]
    },c,true)
  }

  /** Round piping, pole shafts, zips, buckles and glove details. */
  seam(points:XYZ[],r:number,c:Tint,n=6) {
    const front=new Vector3(), normal=new Vector3(), side=new Vector3(), a=new Vector3(), b=new Vector3()
    const delta=new Vector3()
    this.surface(n,points.length-1,(u,_v,i,j)=>{
      const p=points[j]
      if (!i) {
        a.fromArray(points[Math.max(0,j-1)])
        b.fromArray(points[Math.min(points.length-1,j+1)])
        front.subVectors(b,a).normalize()
        if (!j) normal.set(0,0,1)
        if (Math.abs(normal.dot(front))>.97) normal.set(1,0,0)
        side.crossVectors(front,normal).normalize()
        normal.crossVectors(side,front).normalize()
      }
      delta.copy(side).multiplyScalar(r*Math.sin(tau*u)).addScaledVector(normal,-r*Math.cos(tau*u))
      return [p[0]+delta.x,p[1]+delta.y,p[2]+delta.z]
    },c,true)
  }

  triangle(a:XYZ,b:XYZ,c:XYZ,hue:number) {
    const i=this.positions.length/3
    this.point(a,hue)
    this.point(b,hue)
    this.point(c,hue)
    this.triangles.push(i,i+1,i+2)
  }

  build() {
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new Float32BufferAttribute(this.colours,3))
    g.setAttribute('garment',new Float32BufferAttribute(this.tags,1))
    g.setAttribute('skinIndex',new Uint16BufferAttribute(this.skins,4))
    g.setAttribute('skinWeight',new Float32BufferAttribute(this.weights,4))
    g.setIndex(this.triangles)
    g.computeVertexNormals()
    return g
  }
}
