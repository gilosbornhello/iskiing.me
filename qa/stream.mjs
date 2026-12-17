/** Delay and break the two transfers independently. Verify useful interactions
 * before full quality, private caching, cache reuse and the lightweight map. */
import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { preview,workspace } from './service.mjs'
const service=await preview()
const out=workspace('stream')
console.log('Screenshots',out)
const model='**/assets/mountain-*.bin',hd='**/assets/detail-*.bin'
try{
  for(const type of [chromium,webkit]){
    const label=type.name()
    const browser=await type.launch({headless:true,...(type===chromium?{channel:process.env.BROWSER_CHANNEL||'chrome'}:{})})
    try{
      const errors=[]
      const p=await browser.newPage({viewport:{width:390,height:740},isMobile:true,hasTouch:true,locale:'zh-CN'})
      const watch=p=>p.on('pageerror',e=>errors.push(e.message))
      watch(p)
      const screen=key=>p.screenshot({path:out+'/'+label+'-'+key+'.png'})
      let starts=0,extras=0,full=0
      const delay=()=>{let release;const promise=new Promise(r=>release=r);return {promise,release}}
      const base=delay(),detail=delay()
      p.on('request',r=>{if(r.url().endsWith('/model.glb'))full++})
      await p.route(model,async r=>{starts++;await base.promise;await r.continue()})
      await p.route(hd,async r=>{extras++;await detail.promise;await r.continue()})
      await p.goto(service.url+'?view=resort&resort=yunding&paused=1',{waitUntil:'domcontentloaded'})
      const loader=p.locator('#loader')
      await loader.getByText('正在加载雪场').waitFor()
      await p.evaluate(()=>document.fonts.ready)
      await screen('loading')
      const tip=await p.locator('.load-tip').innerText()
      const begin=Number(await p.locator('progress').getAttribute('value'))
      assert(begin>0&&begin<.2)
      await p.setViewportSize({width:844,height:390})
      await screen('wide')
      await p.waitForFunction(t=>document.querySelector('.load-tip')?.textContent!==t,tip)
      const lite=loader.locator('a.light-exhibit')
      await lite.waitFor()
      assert.equal(await lite.getAttribute('href'),'?view=resort&resort=genting&paused=0')
      assert(await lite.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1))
      await screen('light-link')
      await p.setViewportSize({width:390,height:740})
      base.release()
      const ready=p.locator('body[data-ready=true]')
      await ready.waitFor({state:'attached'})
      await p.locator('body[data-sharpening]').waitFor({state:'attached'})
      await screen('base')
      const open=p.locator('button[data-action=index]:visible').first()
      await open.click()
      await p.locator('.sheet-access').waitFor()
      await p.keyboard.press('Escape')
      detail.release()
      await p.locator('body[data-quality=full]').waitFor({state:'attached',timeout:7000})
      await screen('full')
      assert.equal(extras,1)
      assert.equal(starts,1)
      assert.equal(full,0)
      const hasStorage=await p.evaluate(()=>localStorage.getItem('iskiing.saved.starter')!=null)
      await p.goto(service.url+'?view=ski&route=1A&paused=1')
      await p.locator('body[data-quality=full]').waitFor({state:'attached',timeout:7000})
      if(hasStorage){
        assert.equal(starts,1)
        assert.equal(await loader.getAttribute('data-source'),'local')
      }
      const count=starts
      await p.goto(service.url+'?view=plan')
      await ready.waitFor({state:'attached'})
      assert.equal(starts,count)
      await p.close()
      const q=await browser.newPage()
      watch(q)
      await q.addInitScript(()=>{
        const blocked=()=>{throw new DOMException('blocked','SecurityError')}
        for(const k of ['localStorage','caches','indexedDB'])Object.defineProperty(window,k,{get:blocked})
      })
      await q.route(hd,r=>r.abort())
      await q.goto(service.url+'?view=ski&route=HP&paused=1')
      await q.locator('body[data-ready=true][data-quality=standard]').waitFor({state:'attached',timeout:10000})
      await q.locator('button[data-action=index]:visible').first().click()
      await q.locator('.sheet-access').waitFor()
      await q.close()
      const fallback=await browser.newPage()
      watch(fallback)
      await fallback.route(model,r=>r.fulfill({body:'truncated'}))
      await fallback.goto(service.url+'?view=resort&resort=yunding')
      await fallback.locator('body[data-ready=true]').waitFor({state:'attached',timeout:9000})
      assert(await fallback.evaluate(()=>performance.getEntriesByType('resource').some(v=>v.name.endsWith('/model.glb'))))
      assert.deepEqual(errors,[])
      console.log(label,'loading → interactive → full, lean map, private mode, broken HD and GLB fallback OK. IndexedDB:',hasStorage)
    }finally{await browser.close()}
  }
}finally{await service.close()}
