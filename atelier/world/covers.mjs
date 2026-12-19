/** Capture camera cuts from the real exhibit. No remote pictures or alternate
 * rendering engine. A failed scene never receives a generic fallback cover. */
import { chromium } from 'playwright'
import sharp from 'sharp'
import { existsSync, readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { preview } from '../../qa/service.mjs'
import { modelIds } from '../../src/data/series.ts'
import { shard } from './selection.mjs'
const ids=JSON.parse(readFileSync('public/lodge/world.json')).rows.map(a=>a.id).filter(id=>!modelIds.includes(id))
const service=await preview(process.env.RENDER_DIR)
const failed=[]
let browser,page
async function launch(){
  if(browser)await browser.close()
  browser=await chromium.launch({channel:'chrome'})
  page=await browser.newPage({viewport:{width:1120,height:700},locale:'zh-CN'})
}
let counter=0
const shots=[4,13,2,15,1,13,4,2,15,4,1,12]
try{
  for(const id of shard(ids)){
    const dir='public/resorts/'+id+'/'
    if(process.env.RESUME&&existsSync(dir+'thumb.webp')&&existsSync(dir+'cover.webp'))continue
    let error=''
    for(let attempt=0;attempt<3;attempt++){
      try{
        if(!browser||attempt||counter%36===0)await launch()
        const errors=[],loaded=new Set()
        page.removeAllListeners('response')
        page.removeAllListeners('pageerror')
        page.on('pageerror',e=>errors.push(e.message))
        page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());loaded.add(new URL(r.url()).pathname)})
        const shot=Number(process.env.SHOT)||(attempt?[0,4,1][attempt]:shots[ids.indexOf(id)%shots.length])
        await page.goto(service.url+'?view=show&resort='+id+'&shot='+shot+'&paused=1&cinema=1&lang=zh',{waitUntil:'domcontentloaded'})
        await page.waitForSelector('body[data-ready=true][data-view=show]',{timeout:50000})
        assert(loaded.has('/resorts/'+id+'/program.json'))
        assert(loaded.has('/global/sites/'+id+'.bin'))
        assert(!loaded.has('/global/catalog.bin'))
        await page.addStyleTag({content:'#interface,#loader,#scale,#hint,.caption,#story,[data-lang-slot]{display:none!important}'})
        await page.waitForTimeout(360)
        assert.deepEqual(errors,[])
        const frame=await page.screenshot({animations:'disabled'})
        const test=await sharp(frame).stats()
        const sigma=Math.max(...test.channels.map(c=>c.stdev))
        assert(sigma>13&&test.entropy>3,id+' empty frame')
        await sharp(frame).resize(720).webp({quality:78,effort:5}).toFile(dir+'cover.webp')
        await sharp(frame).resize(448).webp({quality:71,effort:5}).toFile(dir+'thumb.webp')
        console.log(id,shot,Math.round(sigma),test.entropy.toFixed(2))
        error=''
        break
      }catch(e){
        error=e.message
        console.warn(id,attempt,error.slice(0,330))
      }
    }
    if(error)failed.push(id)
    counter++
    if(counter>=3&&failed.length===counter)break
  }
}finally{
  if(browser)await browser.close()
  await service.close()
}
assert.deepEqual(failed,[])
