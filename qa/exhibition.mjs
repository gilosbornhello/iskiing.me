/** Full loops in the release renderer with the in-product 4x simulation speed.
 * Never seek or stub animation frames. Check every transition, including 18 → 1. */
import { chromium,webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { preview,workspace } from './service.mjs'
import { modelIds } from '../src/data/series.ts'
import { stories } from '../src/data/stories.ts'
const live=process.argv.includes('--live')
const directory=new Map(JSON.parse(readFileSync('public/lodge/world.json','utf8')).rows.map(row=>[row.id,row]))
const service=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview(process.env.EXHIBIT_ROOT)
const out=workspace('exhibition')
const engine=process.env.WEBKIT?webkit:chromium
const b=await engine.launch(engine===chromium?{channel:'chrome'}:{})
const ids=process.env.ONLY?.split(',')||(live?['genting','yongpyong']:modelIds)
const errors=[],started=Date.now()
try{
 console.log(out)
 const p=await b.newPage({viewport:{width:390,height:790},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN',reducedMotion:'no-preference'})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error'||/Shader Error/i.test(m.text()))errors.push(m.text().slice(0,170))})
 p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
 for(const id of ids){
   const t=Date.now()
   const name=directory.get(id)?.name||stories[id]?.name
   assert(name&&/^[a-z0-9-]+$/.test(id),'Unknown resort '+id)
   await p.goto(service.url+'?view=show&resort='+id+'&speed=4&paused=0&lang=zh',{waitUntil:'domcontentloaded'})
   await p.locator('body[data-ready=true][data-view=show]').waitFor({timeout:live?65000:15000})
   assert((await p.title()).includes(name))
   const data=await p.evaluate(()=>new Promise((resolve,reject)=>{
     const current=document.querySelector('#chapter'), chapters=[]
     const timeout=setTimeout(()=>reject(Error('Incomplete '+JSON.stringify(chapters))),160000)
     const sample=()=>{
       const [number,total]=current.textContent.split('/').map(Number)
       chapters.push([number,total,document.querySelector('.story-title').textContent,document.body.dataset.time,document.body.dataset.eye])
       if(chapters.length===19){clearTimeout(timeout);observer.disconnect();resolve(chapters)}
     }
     const observer=new MutationObserver(sample)
     observer.observe(current,{childList:true,subtree:true})
     sample()
   }))
   assert.deepEqual(data.map(d=>d[0]),[...Array.from({length:18},(_,i)=>i+1),1])
   assert(data.every(d=>d[1]===18&&d[2]?.trim()))
   assert.deepEqual([...new Set(data.map(d=>d[3]))],['day','sunset','night'])
   assert(data.filter(d=>d[4]==='true').length>=3)
   assert.deepEqual(errors,[])
   console.log(id,name,'18 / 18 → 01',Math.round((Date.now()-t)/100)/10+'s')
   await p.screenshot({path:out+'/'+id+'.png'})
 }
 console.log(ids.length,'models',ids.length*18,'chapters',Math.round((Date.now()-started)/1000)+'s','looped without input')
}finally{await b.close();await service.close()}
