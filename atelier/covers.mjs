/** Capture the shipped renderer. Use a development server so covers can be
 * reproduced from a fresh checkout without depending on their own output. */
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { scenes, skills, start } from '../src/earth/trials.ts'
const base=process.env.SITE||'http://127.0.0.1:5173/'
if(!/^http:\/\/(localhost|127\.0\.0\.1):\d+\/$/.test(base))throw Error('Loopback only')
const dir=process.env.LOOK||join(process.env.OSSTACK_SCRATCH_ROOT||tmpdir(),'iskiing-covers')
await mkdir(dir,{recursive:true})
await mkdir('public/trials',{recursive:true})
const params={
  tour:'play&gear=board&look=ponytail&resort=chongli&route=8C&at=.18&camera=orbit&photo=demo&skill=extreme&frame=0.67&azimuth=94&zoom=.525&rise=-1.47&center=.47&left=.71',
  lift:'play&resort=chongli&route=LY1&at=.54&camera=chase&time=sunset&photo=still&left=.72&center=.49&zoom=.68',
  gate:'race&resort=yunding&route=1A&gear=board&look=ponytail&camera=chase&paused=0&time=sunset',
  jump:'play&resort=yunding&route=HP&at=.22&photo=wall&wall=right&trick=grab&frame=.5&gear=board&look=ponytail&camera=side&zoom=.64&rise=-.42&time=sunset&left=.72&center=.45'
}
const variants=Object.entries(params).map(([key,query])=>[key,'?view='+query,1120,586,'src/earth/media/'])
for(const [name,list] of [['scene',scenes],['skill',skills]]){
  for(const [i,t] of list.entries()){
    const pose=t.route==='HP'?'wall&wall=right&trick=grab&frame=.5':t.skill?'demo':t.gear==='board'?'carve':i===4?'tuck':'still'
    const extra=t.camera==='eye'?'':t.route==='HP'?'&zoom=.65&rise=-.38':name==='skill'?'&zoom=.73&frame='+[.79,.24,.68,.67,.26,.27][i]+(i===5?'&left=.41':''):'&zoom=.93&turn=.45'
    variants.push([name+(i+1),start(t)+'&photo='+pose+extra,832,name==='scene'?600:466,'public/trials/'])
  }
}
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:1120,height:586},deviceScaleFactor:1,locale:'zh-CN'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 for(const [name,path,width,height,output] of variants){
   if(process.env.COVERS&&!process.env.COVERS.split(',').includes(name))continue
   await p.setViewportSize({width,height})
   await p.goto(base+path,{waitUntil:'domcontentloaded'})
   if(name==='gate'){
     await p.waitForFunction(()=>parseInt(document.querySelector('#rd-length')?.textContent)>=34,null,{timeout:16000})
     await p.keyboard.press('KeyH')
   }
   await p.locator('body[data-ready=true] #ride[data-clean=true]').waitFor({state:'attached',timeout:6000})
   await p.waitForFunction(()=>!document.body.dataset.sharpening)
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const png=await p.screenshot({path:join(dir,name+'.png')})
   const shot=await sharp(png).resize(width>900?544:512).webp({quality:width>900?74:82,effort:6}).toFile(output+name+'.webp')
   console.log(name,shot.size)
 }
 if(errors.length)throw Error(errors.join(','))
}finally{await browser.close()}
