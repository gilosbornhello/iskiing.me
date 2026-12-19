import { pageTitle } from './brand'
import { explicitLanguage,localize,t } from './i18n/core'
import { inWechat } from './mobile'
import { hasModel, modelId, villageIds } from './data/series'
import './styles/base.css'
import { loading } from './loading'
import { asset } from './data/assets'
import { resort, useResort } from './data/resorts'
import { enableMusic, installLog } from './account'
import { WebGLRenderer, PCFShadowMap } from 'three'
import { Mountain } from './scene/world'
import { CameraRig } from './scene/camera'
import { Traffic } from './scene/traffic'
import { controls } from './scene/controls'
// Reserve the exhibit panels and the paper map for their own entry points.
const openTrailMap=async (reduced=false)=>(await import('./plan')).openTrailMap(reduced)
import { Rider } from './scene/motion'
import { Wake } from './scene/wake'

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const loader=document.querySelector<HTMLElement>('#loader')!

const query=new URLSearchParams(location.search)
const view=query.get('view')
const globalApp=import.meta.env.MODE!=='miniature'
const playing=globalApp&&(view==='play'||view==='race')
const requested=modelId(query.get('resort'))
const miniature=globalApp&&!playing&&view!=='mountain'&&hasModel(requested)
const area=globalApp&&(playing||view==='mountain'||miniature)?(requested||(playing?'yunding':'chongli')):'yunding'
async function boot() {
  document.title=pageTitle(localize(resort.name)+' · '+localize(resort.region.split(' · ').at(-1)||''))
  document.getElementById('exhibit')?.setAttribute('aria-label',localize(resort.name)+' · '+t('三维微缩沙盘'))
  let gl:WebGL2RenderingContext|null=null
  try{gl=canvas.getContext('webgl2',{alpha:true,antialias:true})}catch{/* An embedded browser may deny the graphics context. */}
  if(!gl||typeof WebAssembly==='undefined'){
    if(import.meta.env.MODE!=='miniature'&&area!=='yunding'){
      const fallback=miniature?new URLSearchParams({view:'plan',resort:area,compat:'1'}):new URLSearchParams({view:'map',resort:area,preview:'1',compat:'1'})
      if(explicitLanguage)fallback.set('lang',explicitLanguage)
      location.replace('?'+fallback)
      return
    }
    if(inWechat)return openTrailMap(true)
    throw Error('WebGL 2 不可用')
  }
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setClearColor(0x000000,0)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  const world=new Mountain()
  if(import.meta.env.MODE!=='miniature'&&area!=='yunding'){
    if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(area))throw Error('未知雪场')
    const {loadGlobal}=await import('./global/model')
    window.snowLaunch?.engine?.()
    const programme=miniature?Promise.all([import('./global/exhibit'),
      import('./data/world-program').then(m=>m.ensureProgram(area))]):undefined
    const [shots,model]=await Promise.all([programme,loadGlobal(world,area,n=>{
      if(window.snowLaunch?.engine&&n<.48)return
      const step=n<.29?'读取雪道与索道资料':n<.38?'正在展开高程网格':n<.48?'正在装配索道和滑手':n<.67?'正在铺设山地与雪道':n<.79?'正在连接沿途岔路':n<.88?'正在搭建上山设施':'正在绘制林线'
      loading(.12+.82*n,step,n>=.48?'按所选雪场的轨迹和地形实时生成':undefined)
    })])
    useResort(shots?shots[0].prepareExhibit(model,world.atlas):model)
    document.title=pageTitle(localize(resort.name))
    document.getElementById('exhibit')?.setAttribute('aria-label',localize(resort.name)+' · '+t('三维雪场'))
  }else await world.load(n=>loading(n))
  loading(.96,'滑手就位，正在绘制首帧','进入雪场后即可转动和缩放')
  if(import.meta.env.MODE!=='miniature'&&playing){
    installLog()
    const {startRide}=await import('./ride/index')
    startRide({world,renderer,canvas})
    world.sharpen(()=>{
      renderer.shadowMap.needsUpdate=true
      document.dispatchEvent(new Event('iskiing:invalidate'))
    })
    return
  }
  const rig=new CameraRig(world.snow,world.field,miniature?world.atlas:undefined)
  // Dissolve between distant close-ups. Draw a single still of the outgoing
  // pose inside the render callback, so WebGL never has to preserve every frame.
  const still=document.createElement('canvas')
  still.id='dissolve'
  still.setAttribute('aria-hidden','true')
  still.hidden=true
  canvas.after(still)
  let fade:Animation|undefined
  rig.captureCut=()=>{
    if(fade?.playState==='running')return
    const ctx=still.getContext('2d')
    if(!ctx)return
    still.width=Math.min(1680,canvas.width)
    still.height=Math.round(still.width*canvas.height/canvas.width)
    renderer.render(world.scene,rig.camera)
    ctx.drawImage(canvas,0,0,still.width,still.height)
    still.hidden=false
    fade=still.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-in-out'})
    fade.onfinish=()=>{still.hidden=true;still.width=still.height=1}
  }
  const traffic=new Traffic(world)
  const lodge=import.meta.env.MODE!=='miniature'&&view==='mountain'
  if(lodge)enableMusic()
  const ui=import.meta.env.MODE!=='miniature'&&lodge?new (await import('./lodge/index')).Lodge(world,rig,traffic):new (await import('./ui/interface')).Interface(world,rig,traffic)
  if(import.meta.env.MODE!=='miniature'&&miniature&&villageIds.includes(area)){
    void import('./lodge/settlement').then(m=>m.addVillage(world)).catch(()=>{/* Optional detail, keep the snow field usable offline. */})
  }
  const wakes=Array.from({length:4},()=>new Wake(world.scene))
  const races=new Map<string,Rider[]>()
  for(const rider of traffic.riders){
    if(!rider.cross&&!rider.run.gates)continue
    if(!races.has(rider.name))races.set(rider.name,[])
    races.get(rider.name)!.push(rider)
  }
  let dpr=0
  let last=0
  let lost=false,frozen=false,active=false,running=false
  // Leave time for the slowest camera and light transitions. A still scene
  // then keeps its composited image without submitting more frames to WebGL.
  const transition=rig.reduced?.12:2.3
  let remaining=transition
  const suspend=()=>{
    if(running)renderer.setAnimationLoop(null)
    last=0
    running=false
  }
  const invalidate=(ev?:Event,hold=transition)=>{
    if(ev instanceof CustomEvent&&ev.type==='iskiing:invalidate'&&ev.detail?.shadows)renderer.shadowMap.needsUpdate=true
    if(!active||(running&&ui.playing))return
    const hover=ev instanceof PointerEvent&&!ev.buttons&&
      (ev.type==='pointermove'||ev.type==='pointerover'||ev.type==='pointerout')
    remaining=Math.max(remaining,hover?.09:hold)
    if(!running){
      running=true
      renderer.setAnimationLoop(draw)
    }
  }
  const resize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    dpr=Math.min(devicePixelRatio,inWechat?1.65:2,Math.sqrt((inWechat?1600000:4200000)/(w*h)))
    renderer.setPixelRatio(dpr)
    renderer.setSize(w,h,false)
    rig.resize(w,h)
    ui.resize()
    invalidate()
  }
  resize()
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas)
  else window.addEventListener('resize',resize)
  controls(canvas,rig,(x,y)=>ui.pick(x,y),()=>ui.interact(),(x,y)=>ui.hover(x,y))
  let shadowLight=world.day
  let samples=0,cost=0
  const draw=(now:number)=>{
    if(lost||frozen||document.hidden)return
    const elapsed=last?(now-last)/1000:0
    const dt=Math.min(elapsed,.085)
    last=now
    const sim=ui.playing ? dt*ui.speed:0
    traffic.advance(sim)
    ui.beforeDraw(sim)
    rig.update(dt,ui.playing)
    traffic.draw(rig.camera)
    const rider=traffic.hero instanceof Rider&&rig.current.radius<145?traffic.hero:null
    const group=rider&&races.get(rider.name)
    wakes.forEach((wake,i)=>wake.update(group?group[i]??null:i===0?rider:null,sim,world.night.value))
    world.light(rig.reduced||!now?1:1-Math.exp(-dt*4.8),rig.current.radius)
    if (world.day!==shadowLight) {
      shadowLight=world.day
      window.setTimeout(()=>{
        renderer.shadowMap.needsUpdate=true
        invalidate(undefined,.09)
      },rig.reduced?0:850)
    }
    world.project(rig.camera,renderer.shadowMap.needsUpdate)
    ui.update(dt,sim)
    renderer.render(world.scene,rig.camera)
    if(elapsed>0&&elapsed<.25&&samples<150){
      if (samples>29) cost+=elapsed
      samples++
      if(samples===150&&cost>5.2&&dpr>1.12){
        renderer.setPixelRatio(Math.max(1,dpr*.73))
        invalidate()
      }
    }
    remaining=ui.playing?transition:remaining-dt
    if(remaining<=0)suspend()
  }
  draw(0)
  loading(1,'雪场已就绪','')
  loader.hidden=true
  document.body.dataset.ready='true'
  // A GPU reset and a background tab can overlap. Restart only when all
  // reasons to suspend rendering have cleared and ignore the elapsed gap.
  const activity=()=>{
    last=0
    active=!document.hidden&&!lost&&!frozen
    ui.setActive(active)
    if(active)invalidate()
    else suspend()
  }
  activity()
  world.sharpen(()=>{
    renderer.shadowMap.needsUpdate=true
    invalidate(undefined,.12)
  })
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','pointerover',
    'pointerout','keydown','click','input','change','wheel','focusin','focusout','close','iskiing:invalidate']){
    document.addEventListener(type,invalidate,{capture:true,passive:true})
  }
  document.addEventListener('visibilitychange',activity)
  window.addEventListener('pagehide',()=>{frozen=true;activity()})
  window.addEventListener('pageshow',ev=>{if(ev.persisted||frozen){frozen=false;resize();activity()}})
  document.addEventListener('freeze',()=>{frozen=true;activity()})
  document.addEventListener('resume',()=>{frozen=false;activity()})
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    lost=true
    activity()
    loader.hidden=false
    loader.querySelector('strong')!.textContent='正在恢复三维画面'
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    loader.hidden=true
    renderer.shadowMap.needsUpdate=true
    lost=false
    activity()
  })
}

const flat=view==='plan'
const ready=flat?openTrailMap():boot()
ready.catch(err=>{
  console.error(err)
  loader.hidden=true
  const fallback=document.createElement('section')
  fallback.className='error'
  const note=flat?'线路数据暂时无法打开。请检查资源是否完整。':'三维场景暂时无法打开。请检查网络与浏览器的硬件加速设置。'
  const other=flat?'<a href="?resort='+resort.id+'">查看三维沙盘</a>':'<a href="?resort='+resort.id+'&amp;view=plan">查看平面雪道图</a>'
  fallback.innerHTML='<img alt=""><h1></h1><p>'+note+'</p><div><a href="">重新加载</a>　'+(area==='yunding'?other:'<a href="?view=map&amp;preview=1&amp;resort='+encodeURIComponent(area)+'">查看平面雪道图</a>')+'</div>'
  fallback.querySelector('img')!.src=asset(resort.cover)
  fallback.querySelector('h1')!.textContent=area==='yunding'?resort.name:'暂未打开雪场'
  document.getElementById('exhibit')!.append(fallback)
})
