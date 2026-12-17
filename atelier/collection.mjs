/** Render covers from the real 3D scenes. Use --proof to review shot choices
 * before replacing the versioned files (Chrome + Vite or a local preview). */
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { preview,workspace } from '../qa/service.mjs'
import { modelIds } from '../src/data/series.ts'
import sharp from 'sharp'
const output=process.env.LOOK||workspace('collection')
const proof=process.argv.includes('--proof')
const choices=[4,2,15,13,16,13,8,7,14,16,7,5,12,13]
const service=await preview()
const browser=await chromium.launch({channel:'chrome'})
const ids=process.env.ONLY?.split(',')||modelIds
console.log(output)
try{
 await mkdir(output,{recursive:true})
 const page=await browser.newPage({viewport:proof?{width:720,height:450}:{width:1120,height:700},locale:'zh-CN'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 for(const id of ids){
   const i=modelIds.indexOf(id)
   const shots=process.env.SHOTS?process.env.SHOTS.split(',').map(Number):proof?[1,choices[i],15]:[choices[i]]
   for(const shot of shots){
     const path='?view=show&resort='+id+'&shot='+shot+'&paused=1&cinema=1'
     await page.goto(service.url+path,{waitUntil:'domcontentloaded'})
     await page.waitForSelector('body[data-ready=true][data-view=show]',{timeout:16000})
     await page.addStyleTag({content:'#interface,#loader,#scale,#hint,.caption,#story {display:none!important}'})
     await page.waitForTimeout(340)
     if(errors.length)throw Error(id+' '+errors.join('; '))
     const image=await page.screenshot({animations:'disabled'})
     const filename=join(output,id+'-'+shot+'.png')
     await writeFile(filename,image)
     const meta=await sharp(image).stats()
     if(meta.channels.every(channel=>channel.stdev<4))throw Error(id+' empty frame')
     console.log(id,shot,await page.title())
     if(!proof){
       await sharp(image).resize(448).webp({quality:71,effort:6}).toFile(join(output,id+'-thumb.webp'))
       await sharp(image).resize(720).webp({quality:78,effort:6}).toFile(join(output,id+'.webp'))
     }
   }
 }
}finally{await browser.close();await service.close()}
