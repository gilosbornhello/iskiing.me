import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {workspace,preview} from './service.mjs'
const out=process.env.LOOK||workspace('earth-look')
const service=await preview()
await mkdir(out,{recursive:true})
const type=process.env.WEBKIT?webkit:chromium
const browser=await type.launch({headless:true,...(type===chromium?{channel:'chrome'}:{})})
try{
 const url=service.url
 const query=process.env.URL_QUERY||'?view=earth'
 const sizes=(process.env.SIZES||'1440x900,390x844,844x390').split(',')
 const [firstWidth,firstHeight]=sizes[0].split('x').map(Number)
 const p=await browser.newPage({viewport:{width:firstWidth,height:firstHeight},reducedMotion:process.env.REDUCED?'reduce':'no-preference',deviceScaleFactor:Number(process.env.DPR||1),hasTouch:!!process.env.TOUCH,isMobile:!!process.env.TOUCH,locale:'zh-CN'})
 p.on('pageerror',e=>console.log('ERROR',e.message))
 p.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.log('LOG',msg.text().slice(0,220))})
 if(process.env.CPU)await p.addInitScript(()=>{
    const getContext=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:getContext.call(this,kind,...args)}
 })
 await p.goto(url+query,{waitUntil:'domcontentloaded'})
 try{
  await p.locator('[data-ready=true],.error').first().waitFor({timeout:18000,state:'attached'})
  if(query.startsWith('?view=earth'))await p.locator('.o-earth[data-earth=ready]').waitFor({timeout:4000})
 }catch(e){console.log('load failed',e.message.slice(0,120))}
 console.log(await p.evaluate(()=>[document.body.dataset.view,document.querySelector('.o-earth')?.dataset.engine,document.querySelector('.e-wait')?.textContent,document.querySelector('.error')?.textContent]))
 await p.evaluate(()=>document.fonts.ready)
 if(process.env.SCRIPT)await (new Function('p','return (async()=>{'+process.env.SCRIPT+'})()'))(p)
 if(process.env.HD){
   await p.locator('.o-earth[data-hd=ready]').waitFor({timeout:6500})
   console.log('HD bytes',await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('-hd-')).reduce((b,e)=>b+e.encodedBodySize,0)))
 }
 for(const size of sizes){
   const [width,height]=size.split('x').map(Number)
   await p.setViewportSize({width,height})
   await p.waitForTimeout(Number(process.env.SETTLE||450))
   await p.screenshot({path:out+'/'+(process.env.PREFIX||'')+size+'.png',fullPage:!!process.env.FULL})
 }
}finally{await browser.close();await service.close()}
