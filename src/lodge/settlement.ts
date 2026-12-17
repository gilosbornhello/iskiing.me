import {
  BufferGeometry, Color, Float32BufferAttribute, Mesh, ShapeUtils, Vector2,
} from 'three'
import { asset } from '../data/assets'
import type { Vector } from '../data/resorts'
import type { HeightField } from '../scene/field'
import type { Mountain } from '../scene/world'
import { Parts } from '../global/facilities'
import type { Directory } from './domain'
import { getGlobal } from '../global/site'
import { versioned } from '../loading'
import { villageFile } from '../data/series'
import type { MapPlace, Place } from './places'
import { facade } from './facades'

/** Public OSM exterior rings. No height or facade in this layer is a surveyed
 * property. The geometry is illustrative and never enters the ski field. */
type Village=Pick<Directory,'id'|'sides'|'local'>
interface Base {
  id: string
  properties: { area: string, building: string, levels?: number }
  geometry: {coordinates:[number,number][][]}
}
type Bounds = [number,number,number,number]
type Point = [x:number,z:number]
export interface Roof {
  center: Vector
  width: number
  peak: number
  heading: number
}
interface Building {
  id: string
  ring: Point[]
  bounds: Bounds
  roof: Roof
  base: number
  eaves: number
  glass: boolean
  shade: number
}

function inside(x: number,z: number,outline: Point[]) {
  let yes = false
  for (let i=0,j=outline.length-1;i<outline.length;j=i++) {
    const [a,b] = outline[i], [c,d] = outline[j]
    if ((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) yes = !yes
  }
  return yes
}

function prepare(dir: Village, field: HeightField, data: Base): Building {
  const ring: Point[] = data.geometry.coordinates[0].slice(0,-1).map(([lon,lat]) => {
    const [x,,z] = dir.local(lon,lat)
    return [x,z]
  })
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1])
  const x0 = Math.min(...xs), z0 = Math.min(...zs), x1 = Math.max(...xs), z1 = Math.max(...zs)
  const cx = (x1+x0)/2, cz = (z1+z0)/2
  const ground = ring.map(([x,z]) => field.at(x,z))
  const low = Math.min(...ground), high = Math.max(...ground)
  const {building} = data.properties
  const glass = data.id === 'way/1153883028' || data.id === 'way/1153883030'
  const floors = data.properties.levels ?? (building === 'hotel' ? 6 : building === 'apartments' ? 5 :
    data.id === 'way/1153883032' ? 4 : data.id === 'way/1153883045' ? 1 : 2)
  const base = low-1.7, height = floors*(glass ? 5.1 : 3.9)
  const eaves = high-Math.min(height*.25,(high-low)*.43)+height
  let longest = 0, side = 0, heading = 0, width = 0
  for (let i=0;i<ring.length;i++) {
    const p = ring[i], q = ring[(i+1)%ring.length]
    const dx = q[0]-p[0], dz = q[1]-p[1]
    for (const [x,z] of ring) width = Math.max(width,Math.hypot(x-p[0],z-p[1]))
    if (dx*dx+dz*dz<=longest) continue
    longest = dx*dx+dz*dz
    side = i
    heading = Math.atan2(dz,-dx)
  }
  // Prefer the downhill facade. An oblique approach reveals the side wall.
  const dx = Math.sin(heading)*width, dz = Math.cos(heading)*width
  if (field.at(cx+dx,cz+dz) > field.at(cx-dx,cz-dz)) heading += Math.PI
  heading += .49
  ring.push(...ring.splice(0,side))
  const peak = ring.length === 4 ? eaves + Math.min(4,Math.max(2.2,width*.07)) : eaves
  const center: Vector = [cx,eaves-height*.32,cz]
  const shade = [0xe6cdad,0xdbc8b8,0xc8d1d5,0xf0d1b1][Number(data.id.slice(-1))%4]
  return {id:data.id,ring,base,eaves,glass,shade,bounds:[x0-2,z0-2,x1+2,z1+2],
    roof:{center,width,peak,heading}}
}

export function buildings(dir: Village, field: HeightField, rows: Base[], places: Place[]) {
  const all = rows.filter(row => row.properties.area===dir.id || dir.sides.some(side => row.properties.area===side))
    .map(row => prepare(dir,field,row))
  for (const p of places) {
    if (!p.position || !p.osm) continue
    const [x,,z] = p.position
    const block = all.find(b => b.id===p.osm) ?? all.find(b => inside(x,z,b.ring))
    if (block) p.roof = block.roof
  }
  return all
}

const at = (p: Point,y: number): Vector => [p[0],y,p[1]]
const middle = (a: Point,b: Point): Point => [(a[0]+b[0])/2,(a[1]+b[1])/2]
const dye = new Color()
class Faces {
  readonly xyz: number[] = []
  readonly colors: number[] = []
  readonly uv: number[] = []
  triangle(a: Vector,b: Vector,c: Vector,tint: number) {
    this.xyz.push(...a,...b,...c)
    dye.setHex(tint)
    for (let i=0;i<3;i++) this.colors.push(dye.r,dye.g,dye.b)
  }
  quad(a: Vector,b: Vector,c: Vector,d: Vector,tint: number) {
    this.triangle(a,b,c,tint)
    this.triangle(c,d,a,tint)
  }
  wall(a: Point,b: Point,low: number,high: number,color: number) {
    this.quad(at(a,low),at(b,low),at(b,high),at(a,high),color)
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    if (this.uv.length) g.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    g.computeVertexNormals()
    return g
  }
}

/** One batch for snowy caps and fascia, two for the glazed and timber walls.
 * Rectangular buildings have a folded roof. Preserve concave hotel wings. */
export function townGeometry(all: Building[]) {
  const trim = new Faces(), timber = new Faces(), glazed = new Faces()
  for (const {ring,roof,base,eaves,glass,shade} of all) {
    const walls = glass ? glazed : timber
    const top = eaves-.72
    const levels = Math.max(1,Math.round((top-base)/(glass ? 5.4 : 4.1)))
    for (let i=0;i<ring.length;i++) {
      const p = ring[i], q = ring[(i+1)%ring.length]
      const run = Math.hypot(q[0]-p[0],q[1]-p[1])
      const u = Math.max(1,Math.round(run/(glass ? 2.9 : 4.6)))/4
      const v = levels/2
      walls.wall(p,q,base,top,glass ? 0xffffff : shade)
      walls.uv.push(0,0,u,0,u,v, u,v,0,v,0,0)
      trim.wall(p,q,top,eaves-.21,glass ? 0x985634 : 0x674b46)
      trim.wall(p,q,eaves-.21,eaves,0xe5eff7)
    }
    if (ring.length===4) {
      const [a,b,c,d] = ring
      const left = at(middle(d,a),roof.peak), right = at(middle(b,c),roof.peak)
      trim.quad(at(a,eaves),at(b,eaves),right,left,0xfafcff)
      trim.quad(at(c,eaves),at(d,eaves),left,right,0xe9f4ff)
      trim.triangle(at(b,eaves),at(c,eaves),right,0x75483b)
      trim.triangle(at(d,eaves),at(a,eaves),left,0x75483b)
    } else {
      const indices = ShapeUtils.triangulateShape(ring.map(([x,z]) => new Vector2(x,z)),[])
      for (const [a,b,c] of indices) trim.triangle(at(ring[a],eaves),at(ring[b],eaves),at(ring[c],eaves),0xeef6fc)
    }
  }
  return [trim,timber,glazed].map(batch => batch.geometry())
}

/** Timber returns and snow cornices follow each mapped face. No signage or
 * invented entrance is used as a destination in the POI directory. */
function details(world: Mountain,all: Building[]) {
  const parts = new Parts()
  const bronze = 0x9b593d, iron = 0x344458, frost = 0xf6fcff, wood = 0x885741
  for (const block of all) {
    const {ring,eaves:y,roof,base,glass} = block
    const pavilion = block.id==='way/1153883028'
    for (let i=0;i<ring.length;i++) {
      const p = ring[i], q = ring[(i+1)%ring.length]
      const dx = q[0]-p[0], dz = q[1]-p[1], len = Math.hypot(dx,dz)
      if (len<1.5) continue
      const yaw = Math.atan2(-dz,dx)
      const [x,z] = middle(p,q)
      const box = (s:number,t:number,h:number,w:number,height:number,depth:number,shade:number) =>
        parts.block(x+(s*dx-t*dz)/len,h,z+(s*dz+t*dx)/len,w,height,depth,yaw,shade)
      const over = glass ? 1.4 : .68
      box(0,over*.42,y-.52,len+.72,.69,over*1.24,glass ? bronze : iron)
      box(0,over*.46,y-.09,len+.78,.23,over*1.2,frost)
      if (glass) {
        // Deep timber mullions frame a two-storey strip of glazing.
        const rows = Math.max(1,Math.round(len/4.5))
        for (let j=0;j<=rows;j++)
          box((j/rows-.5)*len,.18,(base+y)/2-.39,.42,y-base-.78,.55,wood)
        box(0,.19,y-(pavilion ? 5.8 : 6.4),len,.48,.74,bronze)
      } else {
        if (len>18) box(0,.18,y-4.8,len,.42,.52,wood)
        if (len>55) {
          // Roof access and mechanical screens give long wings a silhouette.
          box(0,-4,y+1.35,Math.min(12,len*.14),2.7,5.6,iron)
          box(0,-4,y+2.8,Math.min(12,len*.14)+.4,.32,6,frost)
        }
      }
      if (!pavilion || i%2===1) continue
      const deck = world.field.at(x,z)+.86
      box(0,2.5,deck-.6,len*.72,1.2,5,wood)
      box(0,2.5,deck+.04,len*.72,.12,5,0xc99568)
      box(0,2.7,deck+3.83,10,.46,5.5,iron)
      box(0,2.7,deck+4.12,10.1,.18,5.6,frost)
      box(0,.41,deck+1.78,5.2,3.56,.72,iron)
      for (const side of [-1,1]) {
        box(1.07*side,.8,deck+1.59,1.93,3.15,.25,0x4a8898)
        box(4.4*side,4.62,deck+1.82,.38,3.64,.38,bronze)
        box(9*side,4.9,deck+1.03,10,.18,.3,iron)
        for (let j=0;j<6;j++) box(side*(4+j*2),4.9,deck+.5,.19,1,.19,iron)
      }
      for (let j=0;j<3;j++) box(0,5.3+j*.54,deck-.23-j*.22,7.2,.43,.56,wood)
    }
    if (pavilion) {
      const [a,b,c,d] = ring
      const left = middle(d,a), right = middle(b,c)
      const raised = roof.peak+.08
      parts.plank(at(left,raised),at(right,raised),1.1,.29,iron)
      for (const p of [left,right]) parts.block(p[0],raised+.3,p[1],.69,.71,.69,0,bronze)
      for (const shift of [.12,.29,.71,.88]) {
        const point = (p: Point,q: Point): Point => [p[0]+(q[0]-p[0])*shift,p[1]+(q[1]-p[1])*shift]
        const ridge = at(point(left,right),raised)
        parts.plank(at(point(a,b),y+.05),ridge,.32,.2,iron)
        parts.plank(at(point(d,c),y+.05),ridge,.32,.2,iron)
      }
    }
  }
  parts.attach(world,'檐口与露台')
}

export async function readVillage(id:string) {
  const file=villageFile(id)
  if(!file)return
  const path = versioned(asset(file))
  if (location.protocol==='file:' && path.startsWith('/')) return
  const response = await fetch(path)
  if (!response.ok) throw Error('地点资料未载入')
  return await response.json() as {features: Base[]; places?:MapPlace[]}
}

export function settlement(world: Mountain,dir: Village,places: Place[],features:Base[]) {
  const all = buildings(dir,world.field,features,places)
  if(!all.length)return false
  const [caps,stone,glass] = townGeometry(all)
  const roofs = new Mesh(caps,world.enamel)
  roofs.name = '积雪屋顶'
  const wood = facade(world,stone,false), windows = facade(world,glass,true)
  for (const mesh of [roofs,wood,windows]) mesh.receiveShadow = mesh.castShadow = true
  details(world,all)
  world.forest.clearSites?.(all.map(b => b.bounds))
  world.scene.add(roofs,wood,windows)
  return true
}

export async function addVillage(world:Mountain) {
  const site=getGlobal(world.atlas)
  if(!site)return
  const id=site.area.id
  const sides:Village['sides']=id==='chongli'?['wanlong','genting']:id==='wanlong'||id==='genting'?[id]:[]
  const layer=await readVillage(id)
  if(layer && settlement(world,{id,local:(lon,lat)=>site.xy(lon,lat),sides},[],layer.features)){
    document.dispatchEvent(new CustomEvent('iskiing:invalidate',{detail:{shadows:true}}))
  }
}
