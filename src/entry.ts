import './mobile'
import { hasModel,modelId } from './data/series'
import { loading } from './loading'

const params=new URLSearchParams(location.search)
const view=params.get('view')||((params.get('resort')==='yunding'||hasModel(params.get('resort'))||['route','spin','map','cinema','paused','framing'].some(k=>params.has(k)))?'resort':'earth')
const world=['earth','map','passport','expedition','guide','trials','search','cinema','challenge','preferences','favorites']
const gate=world.includes(view)
const shell=document.querySelector<HTMLElement>('#loader')!
if(!window.snowLaunch&&(gate||params.get('resort')!=='yunding'&&['play','race','mountain'].includes(view))){
  shell.querySelector('.load-area')!.textContent='全球雪场'
  shell.querySelector('.load-tip')!.textContent='选择一座雪场，就能从山顶出发'
  if(gate){
    shell.classList.add('world-loading')
    shell.querySelector('.light-map')!.setAttribute('href','?view=plan&resort=yunding')
    shell.querySelector('.light-map')!.textContent='打开云顶平面图'
  }else{
    shell.querySelector('.light-map')!.setAttribute('href','?view=map&resort='+encodeURIComponent(params.get('resort')||'chongli'))
    shell.querySelector('.light-map')!.textContent='先看全球地图'
  }
}
if(!window.snowLaunch)loading(.08,gate?'正在展开地球':'正在准备雪场',gate?'先加载地表预览，选定雪场再下载地形':'优先复用本机已保存的资源')
async function start(){
  const area=modelId(params.get('resort'))||(view==='mountain'?'chongli':'yunding')
  if(view==='china'||view==='featured'||view==='running'){
    const {collection}=await import('./earth/china')
    await collection(view==='running')
    return
  }
  if((['play','race','mountain'].includes(view)||hasModel(area)&&!gate&&view!=='plan')&&area!=='yunding'&&
    (typeof WebGL2RenderingContext==='undefined'||typeof WebAssembly==='undefined')){
    location.replace('?'+(!['play','race','mountain'].includes(view)&&hasModel(area)?new URLSearchParams({view:'plan',resort:area,compat:'1'}):new URLSearchParams({view:'map',resort:area,preview:'1',compat:'1'})))
    return
  }
  if(view==='plan'){
    const {openTrailMap}=await import('./plan')
    await openTrailMap(params.get('compat')==='1')
  }else if(gate){
    const { welcome }=await import('./earth/index')
    await welcome(view)
  }else await import('./main')
}
start().catch(()=>{
  const err=document.createElement('section')
  err.className='error'
  err.style.cssText='position:fixed;inset:0;z-index:91;display:grid;align-content:center;text-align:center;padding:26px;background:#e0eff9;color:#102e4b;font:16px/1.8 sans-serif'
  err.innerHTML='<h2>暂时未能打开雪场</h2><p>请检查网络连接后重试。</p><div><a href="">重试</a>　<a href="?view=plan&amp;resort=yunding">云顶平面图</a></div>'
  document.body.append(err)
})
