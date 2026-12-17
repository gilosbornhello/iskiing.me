/** Headless, isolated mountain render harness. No requests to the live site. */
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const ids = process.argv.length > 2 ? process.argv.slice(2) : ['chongli', 'genting', 'wanlong', 'niseko', 'whistler', 'qianhai']
const mobile = process.env.MOBILE === '1'
const base = resolve(process.env.OSSTACK_SCRATCH_ROOT || 'build', 'iskiing-global-v2', mobile ? 'phone' : 'shots')
await mkdir(base, {recursive:true})
const entry = `
import { PCFShadowMap, WebGLRenderer } from 'three'
import { CameraRig } from '/src/scene/camera'
import { Mountain } from '/src/scene/world'
import { Traffic } from '/src/scene/traffic'
import { loadGlobal } from '/src/global/model'
import { itemKey, useResort } from '/src/data/resorts'
const id = new URLSearchParams(location.search).get('id')
const start=performance.now()
const renderer = new WebGLRenderer({alpha:true, antialias:true, preserveDrawingBuffer:true})
renderer.setSize(innerWidth,innerHeight)
document.body.append(renderer.domElement)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=PCFShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const world = new Mountain()
const resort = await loadGlobal(world,id,()=>{})
useResort(resort)
const elapsed=performance.now()-start
const traffic = new Traffic(world)
const rig = new CameraRig(world.snow,world.field)
rig.reduced=true
rig.resize(innerWidth, innerHeight)
const routes=world.atlas.routes, lifts=world.atlas.lifts
const home=routes.find(r=>r.id===resort.hero)
const cable=lifts.find(l=>l.id===resort.lift)
const red=routes.find(r=>r.level==='advanced'&&r.modelLength>500)
const map=new Map([...routes,...lifts].map(r=>[itemKey(r),r]))
const testClearing=()=>{
  const count=()=>world.scene.children.reduce((total,obj)=>
    total+((obj.isInstancedMesh&&/^(Tree(Far)?|Rock)[0-9]$/.test(obj.name))?obj.count:0),0)
  const land=world.forest
  land.update(rig.camera,true)
  const before=count()
  land.clearSites([[-1e6,-1e6,1e6,1e6]])
  land.update(rig.camera,true)
  const masked=count()
  land.clearSites([])
  land.update(rig.camera,true)
  return {before,masked,restored:count()}
}
const shot=(name,t=.36,key)=>{
  const route=(key&&map.get(key))||home
  const item=name==='lift'?(cable||route):name==='carve'?(red||route):route
  const light=name==='night'?'night':name==='sunset'||name==='sunpan'||name==='eye'?'sunset':'day'
  renderer.shadowMap.needsUpdate=true
  world.day=light
  traffic.hero=null
  rig.eye(false)
  if(name==='overview'||name==='sunset') rig.home()
  else if(name==='sunpan'||name==='panorama'){
    rig.home()
    rig.goal.yaw=resort.heading+.68
    rig.goal.radius*=innerWidth<innerHeight?.55:.77
    rig.goal.tilt=.48
    rig.goal.fov=innerWidth<innerHeight?44:35
  }
  else if(name==='detail')rig.detail(item)
  else{
    const guest=traffic.follow(item,t)
    if(!guest)throw Error('No guest on '+item.id)
    rig.eye(name==='eye'||name==='night')
    rig.follow(guest)
  }
  traffic.eyeView=rig.eyeView
  rig.cutToNext()
  rig.update(.016,false)
  for(let k=0;k<30;k++)world.light(1,rig.current.radius)
  world.project(rig.camera,true)
  traffic.draw(rig.camera)
  renderer.render(world.scene,rig.camera)
  world.project(rig.camera,false)
  renderer.render(world.scene,rig.camera)
  const {calls,triangles}=renderer.info.render
  return {name,route:item.id,calls,triangles,terrain:world.snow.geometry.index.count/3}
}
window.probe={shot,testClearing,elapsed,hero:home.id,cable:cable?.id,guests:traffic.guests.length}
`
const server=await createServer({
  configFile:false,root:process.cwd(),cacheDir:resolve(base,'vite'),
  server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false,watch:null},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js','three/addons/libs/meshopt_decoder.module.js']},
  plugins:[{
    name:'global-render-test',
    resolveId:id=>id==='/__global_probe__.js'?id:undefined,
    load:id=>id==='/__global_probe__.js'?entry:undefined,
    configureServer(vite){
      vite.middlewares.use('/scenes',(_req,res)=>{
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"></head><body style="margin:0;overflow:hidden;background:linear-gradient(#adcfec,#eaf8ff)"><script type="module" src="/__global_probe__.js"></script></body></html>')
      })
    },
  }],
})
await server.listen()
let browser
try{
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
  const url='http://127.0.0.1:'+server.httpServer.address().port
  for(const id of ids){
    const page=await browser.newPage({
      viewport:mobile?{width:430,height:900}:{width:1180,height:740},
      isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
    })
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.error(e.text())}})
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
    await page.goto(url+'/scenes?id='+id)
    await page.waitForFunction(()=>Boolean(window.probe),null,{timeout:20000})
    console.log(id,await page.evaluate(()=>({
      ms:Math.round(window.probe.elapsed),hero:window.probe.hero,cable:window.probe.cable,guests:window.probe.guests,
    })))
    const {before,masked,restored}=await page.evaluate(()=>window.probe.testClearing())
    if(id==='chongli')assert.ok(before>100)
    if(id==='qianhai')assert.equal(before,0)
    assert.equal(masked,0)
    assert.equal(restored,before)
    for(const scenario of (process.env.RENDERS||'overview,sunset,ski,eye,lift,carve,night').split(',')){
      const [name,at,key]=scenario.split('-')
      const result=await page.evaluate(([name,at,key])=>window.probe.shot(name,at?Number(at):undefined,key),[name,at,key])
      console.log(name,result.route,result.calls,result.triangles)
      assert.ok(result.calls>2&&result.triangles>result.terrain)
      const image=await page.screenshot({type:'jpeg',quality:92,path:resolve(base,id+'-'+scenario+'.jpg')})
      assert.ok(image.length>5500)
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
