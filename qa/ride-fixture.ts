/** Development-only host used to exercise the game in isolation from the shell. */
import { WebGLRenderer,PCFShadowMap,Raycaster,Vector2,Vector3 } from 'three'
import '../src/styles/base.css'
import { useResort } from '../src/data/resorts'
import { Mountain } from '../src/scene/world'
import { startRide } from '../src/ride/index'

const canvas=document.querySelector<HTMLCanvasElement>('#stage')!
const loader=document.querySelector<HTMLElement>('#loader')!
const progress=(n:number)=>loader.querySelector('progress')!.value=n
const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
renderer.setClearColor(0x000000,0)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=PCFShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const world=new Mountain()
const site=new URLSearchParams(location.search).get('resort')
if (site && site!=='yunding') {
  const {loadGlobal}=await import('../src/global/model')
  useResort(await loadGlobal(world,site,progress))
} else await world.load(progress)
let last:import('three').Camera
const render=renderer.render.bind(renderer)
renderer.render=(scene,camera)=>{last=camera;render(scene,camera)}
startRide({canvas,world,renderer})
Object.assign(window,{
  rideMemory:()=>({...renderer.info.memory,frames:renderer.info.render.frame,
    programs:renderer.info.programs?.length,draws:renderer.info.render.calls,
    children:world.scene.children.length,triangles:renderer.info.render.triangles}),
  hits:(u:number,v:number)=>{
    const ray=new Raycaster()
    ray.setFromCamera(new Vector2(2*u-1,1-v*2),last)
    ray.far=45
    const hits=ray.intersectObjects(world.scene.children,true)
    return {camera:last.position.toArray(),direction:last.getWorldDirection(new Vector3()).toArray(),hits:
      hits.filter(h=>h.object.visible).slice(0,18).map(h=>[h.object.name,h.object.parent?.name,h.instanceId,h.distance,h.point.toArray()])}
  },
})
