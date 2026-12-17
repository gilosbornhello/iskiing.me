/** Wall-clock playback under Chromium with optional GPU reset and a frozen tab.
 * No application hooks. Output goes to an isolated scratch directory. */
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {join} from 'node:path'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {preview,workspace} from './service.mjs'

const base=workspace('endurance')
const local=await preview()
const seconds=Number(process.env.SOAK_SECONDS??210)
assert(Number.isFinite(seconds)&&seconds>=0&&seconds<=7200)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:900,height:560},deviceScaleFactor:1,locale:'zh-CN'})
const cdp=await page.context().newCDPSession(page)
const errors=[],photos=new Set(),samples=[],chapters=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{
  if(m.type()==='error'||/Shader Error/i.test(m.text()))errors.push(m.text().slice(0,260))
})
page.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORT'))errors.push(r.url())})
page.on('request',r=>{
  if(!r.url().startsWith(local.url)&&!/^(?:blob|data):/.test(r.url()))errors.push(r.url())
})
async function load(query){
  await page.goto(local.url+query,{waitUntil:'domcontentloaded'})
  await page.locator('body[data-ready=true]').waitFor()
  await page.waitForTimeout(1000)
}
async function evidence(name){
  const data=await page.screenshot({type:'jpeg',quality:86,path:join(base,name+'.jpg')})
  assert(data.length>5500,'Unexpectedly blank frame '+name)
  const hash=createHash('sha256').update(data).digest('hex')
  assert(!photos.has(hash),'Repeated still frame '+name)
  photos.add(hash)
}
async function sample(t){
  await cdp.send('HeapProfiler.collectGarbage')
  const m=await cdp.send('Performance.getMetrics')
  const value=k=>m.metrics.find(v=>v.name===k)?.value
  const entry={t,chapters:chapters.length,loops:chapters.filter(n=>n===1).length-1,
    heap:+(value('JSHeapUsedSize')/1048576).toFixed(2),
    nodes:value('Nodes'),listeners:value('JSEventListeners'),documents:value('Documents')}
  samples.push(entry)
  console.log(JSON.stringify(entry))
  await evidence('frame-'+t)
}

try{
  console.log('Endurance folder',base)
  await cdp.send('Performance.enable')
  await load('?view=loop&speed=4&at=.4&paused=0')
  const pos=async()=>Number(await page.locator('#journey-progress').inputValue())
  await page.locator('button[data-action=sound]').click()
  await page.locator('button[aria-label="关闭环境音"]').waitFor()
  await evidence('before')
  await page.evaluate(()=>{
    const canvas=document.querySelector('#stage')
    const gl=canvas.getContext('webgl2')
    const extension=gl.getExtension('WEBGL_lose_context')
    if(!extension)throw Error('Context loss extension missing')
    canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>extension.restoreContext(),1200),{once:true})
    extension.loseContext()
  })
  await page.locator('#loader:not([hidden])').waitFor({timeout:4800})
  const paused=await pos()
  await page.waitForTimeout(360)
  assert.equal(await pos(),paused)
  await page.locator('#loader[hidden]').waitFor({state:'attached',timeout:14000})
  await page.waitForTimeout(2150)
  assert(await pos()>paused)
  assert.equal(await page.locator('body').getAttribute('data-circuit'),'true')
  await evidence('restored')
  console.log('Recovered from simulated GPU context loss')
  // Playwright emulates foreground tabs, even for a second window. Drive
  // standard visibility events in this disposable test document, then restore
  // its original inherited getters. No access to the app's internal objects.
  async function visibility(hidden){
    return page.evaluate(turnOff=>{
      if(turnOff){
        Object.defineProperty(document,'hidden',{value:true,configurable:true})
        Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true})
      }else{
        delete document.hidden
        delete document.visibilityState
      }
      document.dispatchEvent(new Event('visibilitychange'))
      return document.visibilityState
    },hidden)
  }
  assert.equal(await visibility(true),'hidden')
  const from=await pos()
  await page.waitForTimeout(1650)
  assert.equal(await pos(),from,'Timeline moved while hidden')
  await page.evaluate(()=>document.dispatchEvent(new Event('freeze')))
  assert.equal(await visibility(false),'visible')
  await page.waitForTimeout(650)
  const to=await pos()
  assert.equal(to,from,'Timeline moved while frozen')
  await page.evaluate(()=>document.dispatchEvent(new Event('resume')))
  await page.waitForTimeout(1340)
  assert(await pos()>to,'Animation did not resume')
  await evidence('thawed')
  console.log('Simulated hidden and frozen states resumed in place',from,to,await pos())
  if(seconds>0){
    await load('?view=show&paused=0&speed=4')
    const started=Date.now()
    let checkpoint=6
    while(true){
      const t=Math.round((Date.now()-started)/1000)
      const n=Number((await page.locator('#chapter').innerText()).split('/')[0])
      assert(n>=1&&n<=18)
      if(n!==chapters.at(-1)){
        if(chapters.length)assert.equal(n,chapters.at(-1)%18+1,'Chapter out of order')
        chapters.push(n)
      }
      if(t>=checkpoint){
        await sample(t)
        checkpoint+=29
      }
      if(t>=seconds)break
      assert.equal(errors.length,0,errors.join('\n'))
      await page.waitForTimeout(740)
    }
    await sample(seconds+1)
    const steady=samples.filter(s=>s.t>=60)
    if(steady.length>2){
      const delta=steady.at(-1).heap-steady[0].heap
      assert(delta<32,'Retained heap grew by '+delta+' MiB')
      assert(steady.at(-1).listeners<=steady[0].listeners+12,'Listener count keeps growing')
      console.log('Retained heap delta since warm-up',delta.toFixed(2),'MiB')
    }
    assert(chapters.length>=Math.floor(seconds*.24),'Unexpected stall')
    console.log(chapters.length,'chapters including',chapters.filter(n=>n===1).length-1,'full loops')
  }
  assert.deepEqual(errors,[])
}finally{
  await writeFile(join(base,'endurance.json'),JSON.stringify({errors,chapters,samples},null,2))
  await browser.close()
  await local.close()
}
