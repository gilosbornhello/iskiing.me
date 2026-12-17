/** Take responsive captures and audit horizontal overflow in each panel. */
import { chromium, webkit } from 'playwright'
import {mkdir} from 'node:fs/promises'
import {workspace,preview} from './service.mjs'
import {strict as assert} from 'node:assert'
const dir=process.env.LOOK||workspace('earth-panels')
const service=await preview()
await mkdir(dir,{recursive:true})
const base=service.url
const engine=process.env.WEBKIT?webkit:chromium
const browser=await engine.launch(engine===webkit?{}:{channel:'chrome'})
try{
 const errors=[]
 const p=await browser.newPage({locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
 p.on('pageerror',e=>errors.push('ERROR '+e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,225))})
 await p.goto(base+'?view=earth',{waitUntil:'domcontentloaded'})
 for(const size of (process.env.SIZES||'390x844,320x568,844x390,1440x900').split(',')){
   const [width,height]=size.split('x').map(Number)
   await p.setViewportSize({width,height})
   for(const page of (process.env.PAGES||'passport,expedition,trials,skills,challenge,guide,cinema').split(',')){
    const section=page==='skills'?'trials':page
    await p.locator('[data-section='+section+']').first().evaluate(el=>el.click())
    await p.locator('body[data-view='+section+'] .p-frame').waitFor({timeout:6000})
    if(page==='skills')await p.locator('[data-tab=skills]').click()
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(130)
    const issues=await p.evaluate(()=>[...document.querySelectorAll('.p-frame,.p-body,.p-content,.p-destination,.p-prefs,.p-choices,.p-journal,.p-links,.p-stations,.p-grid,.p-figcaption,.p-reading')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className+' '+e.clientWidth+'<'+e.scrollWidth))
    if(issues.length)errors.push([size,page,issues])
    await p.screenshot({path:dir+'/'+(process.env.PREFIX||'p')+page+size+'.png'})
    await p.keyboard.press('Escape')
    await p.locator('body[data-view=earth]').waitFor()
   }
   console.log(engine.name(),size,'checked')
 }
 if(errors.length)console.log(errors)
 assert.deepEqual(errors,[])
} finally{await browser.close();await service.close()}
