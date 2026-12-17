import { Float32BufferAttribute, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { Resort } from '../data/resorts'
import type { Mountain } from '../scene/world'
import { compileAtlas, describe } from './atlas'
import { fetchBytes } from './catalog'
import { buildFacilities } from './facilities'
import { AlpineForest, forestLevel } from './forest'
import { Corridors, Raster, SkiField } from './grid'
import { buildHall } from './hall'
import { equipTraffic } from './miniatures'
import { fetchSite, readRopes, readSlopes } from './payload'
import { mountSurface } from './surface'

export { getGlobal } from './site'
export type { GlobalSite, LiftInfo, RunInfo } from './site'

async function meshes(world:Mountain,path:string){
  const bytes=await fetchBytes(path)
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const {scene}=await loader.parseAsync(bytes.buffer,'')
  scene.updateMatrixWorld(true)
  const v=new Vector3()
  scene.traverse(obj=>{
    if(!(obj instanceof Mesh))return
    const g=obj.geometry
    const pos=g.getAttribute('position'),points=new Float32Array(pos.count*3)
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld).multiplyScalar(1000).toArray(points,3*i)
    }
    g.setAttribute('position',new Float32BufferAttribute(points,3))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    world.kits.set(obj.name,g)
  })
}

async function kits(world:Mountain){
  await meshes(world,'/global/kits.glb')
  // A skier can ride immediately, even if the network drops during the trip.
  // Load the cabin details when the passenger has actually boarded.
  let retried=false
  const request=()=>{
    world.prepareCabins=undefined
    meshes(world,'/global/cabins.glb').then(()=>{
      world.kits.set('TrainingInside',world.kits.get('ChairInside')!.clone().scale(.57,1,1))
      document.dispatchEvent(new Event('iskiing:invalidate'))
    }).catch(()=>{
      if(retried)return
      retried=true
      window.setTimeout(()=>{world.prepareCabins=request},4000)
    })
  }
  world.prepareCabins=request
  if(!world.kits.has('Gondola')||!world.kits.has('RedLegs'))throw Error('缺少角色模型')
  equipTraffic(world)
}

const frame=()=>typeof requestAnimationFrame==='undefined'?Promise.resolve():new Promise<void>(done=>requestAnimationFrame(()=>done()))

/** Load a playable mountain without prefetching the country directory. The
 * packaged data and asset kit are the only requests needed by a deep link. */
export async function loadGlobal(world:Mountain,id:string,progress:(n:number)=>void):Promise<Resort>{
  const mobile=typeof matchMedia!=='undefined'&&matchMedia('(pointer:coarse)').matches
  progress(.04)
  const [data]=await Promise.all([fetchSite(id,progress),kits(world)])
  progress(.48)
  await frame()
  const sea=Math.min(data.area.low,0)
  const dem=new Raster(data.near,sea),backdrop=new Raster(data.far,sea)
  const paths=readSlopes(data),ropes=readRopes(data)
  const lanes=new Corridors(dem,paths,data.area.indoor)
  backdrop.translate(lanes.bias)
  const field=new SkiField(dem,lanes,paths,mobile)
  progress(.67)
  if(mobile)await frame()
  const board=compileAtlas(data,field,paths,ropes,mobile)
  world.atlas=board.atlas
  if(data.area.simulation==='air')(await import('./helicopter')).equipAircraft(world)
  progress(.79)
  mountSurface(world,field,backdrop,mobile,forestLevel(data))
  buildFacilities(world,field,lanes,board.ropeways,data,mobile)
  if(lanes.hall)buildHall(world,lanes.hall)
  progress(.88)
  if(mobile)await frame()
  world.forest=new AlpineForest(world,data,field,lanes,paths,board.ropeways,mobile)
  world.light(1,Math.hypot(dem.x,dem.z)*2)
  progress(.96)
  return describe(data,board)
}
