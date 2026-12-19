/** Check the numbers rendered in a WeChat-sized window, including the
 * difference between the homepage and the larger searchable survey. */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { chromium, webkit, devices } from 'playwright'
import { preview, workspace } from './service.mjs'
const live=process.argv.includes('--live')
const site=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const out=workspace('home-numbers')
const {countries,total,runs}=JSON.parse(readFileSync('src/data/completed.json'))
console.log('Home',out)
try{
 for(const [engine,model] of [[chromium,'Pixel 7'],[webkit,'iPhone 14']]){
  const profile=devices[model],name=engine.name()
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
  try{
   const page=await browser.newPage({...profile,locale:'zh-CN',userAgent:profile.userAgent+' MicroMessenger/8.0.60 NetType/WIFI'})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
   await page.goto(site.url+'?from=singlemessage',{waitUntil:'domcontentloaded',timeout:75000})
   await page.waitForSelector('body[data-ready=true] .e-facts',{timeout:65000})
   const figures=await page.locator('.e-facts b').allTextContents()
   assert.deepEqual(figures.map(s=>Number(s.replaceAll(',',''))),[countries,total,runs])
   assert(!(await page.locator('body').innerText()).includes('4,833'))
   for(const width of [390,320]){
     await page.setViewportSize({width,height:width===320?610:844})
     await page.waitForTimeout(200)
     const box=await page.locator('.e-facts').boundingBox()
     assert(box.x>=-1&&box.x+box.width<=width+1,JSON.stringify(box))
     await page.screenshot({path:out+'/'+name+'-'+width+'.png'})
   }
   assert.deepEqual(errors,[])
   console.log(name,figures.join(' · '),'verified')
  }finally{await browser.close()}
 }
}finally{await site.close()}
