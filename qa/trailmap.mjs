/** One independent A3 sheet rendered with the same transform as the online map. */
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {preview} from './service.mjs'

const local=await preview()
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
  const p=await browser.newPage({viewport:{width:1588,height:1122},locale:'zh-CN'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('requestfailed',r=>errors.push(r.url()))
  p.on('request',r=>{if(r.url().includes('.glb'))errors.push('Plan fetched a mesh')})
  await p.emulateMedia({media:'print'})
  await p.goto(local.url+'?view=plan')
  await p.locator('body[data-ready=true]').waitFor()
  await p.evaluate(async()=>{
    await document.fonts.ready
    await document.querySelector('#flat-paper').decode()
    document.querySelectorAll('.sheet a').forEach(a=>{if(!a.href.startsWith('https://'))a.removeAttribute('href')})
  })
  assert.equal(await p.locator('button.sheet-row').count(),45)
  assert.equal(await p.locator('#flat-map .ski-code').count(),45)
  const gap=await p.evaluate(()=>{
    const pos=k=>document.querySelector(k).getBoundingClientRect()
    return {page:+(pos('.sheet').bottom-pos('.sheet-license').bottom).toFixed(1),
      last:+(pos('.sheet-license').top-pos('.sheet-note').bottom).toFixed(1)}
  })
  console.log('Allowance in px',gap)
  await mkdir('output/pdf',{recursive:true})
  const path='output/pdf/云顶雪道全图.pdf'
  const data=await p.pdf({path,preferCSSPageSize:true,printBackground:true,tagged:true,outline:true})
  console.log(path,data.length,'bytes')
  assert(gap.page>=15&&gap.last>=-1,'Directory overflows the sheet')
  assert.equal(data.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1)
  assert.deepEqual(errors,[])
}finally{await browser.close();await local.close()}
