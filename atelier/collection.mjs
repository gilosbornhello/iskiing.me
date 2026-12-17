/** Render covers from the real 3D scenes. Use --proof to review shot choices
 * before replacing the versioned files (Chrome + Vite or a local preview). */
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { preview,workspace } from '../qa/service.mjs'
import { originals,modelIds } from '../src/data/series.ts'
import sharp from 'sharp'
const output=process.env.LOOK||workspace('collection')
const proof=process.argv.includes('--proof')
const choices={
  ...Object.fromEntries([...originals,'chongli'].map((id,i)=>[id,[4,2,15,13,16,13,8,7,14,16,7,5,12,13][i]])),
  // CN
  "xiaohaituo":2, "w1097096892":16, "w1037156692":13, "w1347997784":1, "w1313911201":13, "silk-road":4, "w1033576624":16,
  "cuiyunshan":2, "w1346380124":13, "dolomiti-china":15, "nanshan":4, "w1355941502":13, "w1333161786":1, "w1358520412":2,
  "xiling":13, "w1291650369":16, "w1007213246":4, "changchengling":13, "r13797872":4, "w1347762380":2, "shixuechuan":16,
  "w756859588":13, "w1355956620":1, "w1524517512":16, "w536749985":13, "w1354183490":2, "s13803":4, "w1065847592":15,
  "w1312749200":13, "w1291648706":1, "w958363389":4, "w1355944517":2, "w549563446":13, "w1125982668":16, "w1355941468":2,
  "w998811773":4, "s13824":16, "w1312747745":13,
  // JP
  "niseko":13, "nozawa":1, "zao":4, "w1081650975":2, "w773558920":13, "w1087368359":4, "hakuba":16,
  "furano":13, "w1081650641":2, "w479915906":15, "w934055659":1, "w913328023":16, "w322310180":13, "w997044732":15,
  "w949500907":4, "w679253285":16, "w1201572090":2, "w773558921":13, "w952129313":2, "w937086872":4, "w937384805":4,
  "w677033105":15, "w948328123":2, "w1567821254":13, "w1189278314":16, "w936983347":4, "w464023310":1, "w1257259815":13,
  "w937101624":16, "w682257433":2,
  // EU
  "dolomiti":4, "amade":13, "trois-vallees":2, "portes-du-soleil":4, "paradiski":13, "r17261841":2, "w342018770":4,
  "arlberg":13, "r4643831":2, "zermatt":15,
  // NA
  "whistler":13, "park-city":2, "big-sky":4, "vail":16, "deer-valley":2, "w1124250244":16, "s497":4,
  "sun-peaks":13, "w1144096092":15, "w531000583":16, "w460246666":13, "w530998526":2, "w528965906":4, "w476840539":13,
  "s510":16, "w531005986":13, "w1228774360":2, "w1023308078":4, "w476844342":13, "w1388611703":16,
  // NZ
  "cardrona":13, "r11082908":16, "coronet-peak":4, "w627625381":2, "r11082909":16, "r6343180":2, "remarkables":4,
  "w409218690":13, "w1304015654":4, "w506960983":16, "r11082910":13, "w991056806":2, "w1020172394":16, "w274760683":4,
  "w274760686":15, "w850016471":16, "w274760685":13, "r11082907":4, "w976135206":13, "nz-hanmer":4, "nz-tukino":13,
  "w274760684":4, "nz-awakino":13, "w339468206":4, "nz-aoraki":2, "nz-ben-ohau":4, "nz-tasman":13, "nz-harris":2,
  "nz-richardson":2, "nz-arrowsmith":13,
}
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
   if(!modelIds.includes(id))throw Error('Unknown area '+id)
   const chosen=choices[id]
   if(!chosen)throw Error('Unreviewed scene '+id)
   const shots=process.env.SHOTS?process.env.SHOTS.split(',').map(Number):proof?[1,chosen,15]:[chosen]
   for(const shot of shots){
     const path='?view=show&resort='+id+'&shot='+shot+'&paused=1&cinema=1'
     if(process.env.RESUME&&existsSync(join(output,id+(proof?'-'+shot+'.png':'-thumb.webp'))))continue
     console.log('render',id,shot)
     await page.goto(service.url+path,{waitUntil:'domcontentloaded'})
     await page.waitForSelector('body[data-ready=true][data-view=show]',{timeout:36000})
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
