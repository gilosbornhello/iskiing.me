/** Real requests in two independent browsers. Block the secondary data first,
 * then prove reuse after navigation, recovery and a private H5 session. */
import { strict as assert } from 'node:assert'
import { chromium, webkit } from 'playwright'
import { preview,workspace } from './service.mjs'

// A deliberately blocked module keeps document.fonts.ready pending in WebKit.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1'
const site=await preview(),out=workspace('world-stream')
const gate=()=>{let open;const promise=new Promise(r=>open=r);return {promise,open}}
console.log('Captures',out)
const idPath=url=>new URL(url).pathname
const kit='/global/kits.glb',catalog='/global/catalog.bin',ridge='/global/sites/chongli.bin'
const play='?view=play&gear=skis&resort=chongli&from=singlemessage&paused=1'
const origin=new URL(site.url).origin
const ready=page=>page.locator('body[data-ready=true]').waitFor({state:'attached'})
const goto=(p,route='')=>p.goto(site.url+route,{waitUntil:'domcontentloaded'})
try{
  for(const type of [chromium,webkit]){
    const label=type.name()
    const browser=await type.launch(type===chromium?{channel:process.env.BROWSER_CHANNEL||'chrome'}:{})
    const opt={isMobile:true,hasTouch:true,viewport:{width:390,height:742},locale:'zh-CN',
      userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN'}
    const issues=[]
    async function phone(net='WIFI'){
      const p=await browser.newPage({...opt,userAgent:opt.userAgent.replace('NetType/WIFI','NetType/'+net)})
      p.setDefaultTimeout(18000)
      const requests=[]
      p.on('pageerror',err=>issues.push(err.message))
      p.on('request',r=>{
        const url=new URL(r.url())
        if(!url.protocol.startsWith('http'))return
        if(url.origin!==origin)issues.push('Non-site request '+url.href)
        if(/^\/(global|planet)\/.*\.(?:glb|bin)$/.test(url.pathname)&&!/^[a-f0-9]{16}$/.test(url.searchParams.get('v')||''))issues.push('Not versioned '+url.href)
        requests.push(url.pathname)
      })
      await p.addInitScript(()=>{
        window.stages=[]
        window.blocks=[]
        document.addEventListener('securitypolicyviolation',e=>window.blocks.push([e.violatedDirective,e.blockedURI]))
        new MutationObserver(()=>{
          const b=document.querySelector('#loader')
          if(!b)return
          const stage=[Number(b.querySelector('progress')?.value??0),b.querySelector('strong')?.textContent,b.querySelector('.load-note')?.textContent]
          if(window.stages.at(-1)?.join()!==stage.join())window.stages.push(stage)
        }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['value']})
      })
      const count=path=>requests.filter(u=>u===path).length
      const snap=async key=>{await p.waitForTimeout(240);return p.screenshot({path:out+'/'+label+'-'+key+'.png'})}
      return {p,requests,count,snap}
    }
    const clean=async p=>{
      const [blocks,stages]=await p.evaluate(()=>[window.blocks,window.stages])
      assert.deepEqual(blocks,[])
      assert(stages.every(([v],i)=>v>=0&&v<=1&&(i===0||v>=stages[i-1][0])),'Progress is monotonic '+JSON.stringify(stages))
      return stages
    }
    try{
      const {p,requests,count,snap}=await phone()
      const earth=gate(),art=gate(),kitDelayed=gate()
      await p.route(/\/assets\/earth-[^/]+\.js$/,async r=>{await earth.promise;await r.continue()})
      await p.route(/\/assets\/(?:day|night|cloud)-hd-.*\.webp$/,async r=>{await art.promise;await r.continue()})
      await p.route(/\/global\/kits\.glb/,async r=>{await kitDelayed.promise;await r.continue()})
      const home=goto(p,'?from=singlemessage&isappinstalled=0')
      await p.locator('#loader.world-loading').waitFor()
      const tip=await p.locator('.load-tip').textContent()
      await p.waitForFunction(t=>document.querySelector('.load-tip').textContent!==t,tip)
      await snap('home')
      earth.open();await home;await ready(p)
      await p.locator('.o-earth[data-earth=ready]').waitFor()
      const before=await p.locator('.e-pick').textContent()
      await p.locator('[data-action=shuffle]').tap()
      assert.notEqual(await p.locator('.e-pick').textContent(),before)
      assert(!requests.some(u=>/\/global\/|\/resorts\/|\/(?:main|ride|model|lodge|map)-.+\.js|\.mp4$/.test(u)))
      await clean(p)
      art.open()
      await goto(p,play)
      await p.waitForFunction(()=>!!document.querySelector('#loader')?.dataset.site)
      await snap('partial')
      assert.equal(count(kit),1)
      assert.equal(count(ridge),1)
      assert.equal(count(catalog),0)
      assert(await p.locator('#loader').isVisible())
      assert((await p.locator('progress').evaluate(b=>b.value))<.6)
      assert.equal(requests.filter(u=>u.startsWith('/global/sites/')).length,1)
      kitDelayed.open()
      await ready(p)
      await p.locator('#ride').waitFor()
      await p.waitForFunction(()=>localStorage.getItem('iskiing.saved.kit'))
      await clean(p)
      assert.equal(count(kit),1)
      assert.equal(count(ridge),1)
      await goto(p,'?view=mountain&resort=chongli')
      await ready(p)
      await p.locator('.lod').waitFor()
      assert.equal(count(kit),1)
      assert.equal(count(ridge),1)
      assert.equal(await p.locator('#loader').getAttribute('data-kit'),'local')
      assert.equal(await p.locator('#loader').getAttribute('data-site'),'local')
      assert((await clean(p)).some(([,title,detail])=>/本机加速|缓存恢复/.test(detail+title)))
      await goto(p,'?view=play&resort=niseko&gear=board&paused=1')
      await ready(p)
      assert.equal(count(kit),1)
      assert.equal(count('/global/sites/niseko.bin'),1)
      assert.equal(count(catalog),0)
      // A stale or damaged record must be recovered without clearing scores.
      await p.evaluate(()=>new Promise((resolve,reject)=>{
        const q=indexedDB.open('iskiing.mountains',1)
        q.onerror=()=>reject(q.error)
        q.onsuccess=()=>{
          const db=q.result,tx=db.transaction('packs','readwrite'),table=tx.objectStore('packs'),req=table.get('kit')
          req.onsuccess=()=>{const data=req.result;new Uint8Array(data.bytes)[200]^=127;table.put(data,'kit')}
          tx.oncomplete=()=>{db.close();resolve()}
          tx.onerror=()=>reject(tx.error)
        }
      }))
      await goto(p,play);await ready(p)
      assert.equal(count(kit),2)
      assert.equal(count(catalog),0)
      assert(!requests.some(k=>k.includes('model.glb')||/\/(?:mountain|detail)-[^/]+\.bin$/.test(k)))
      await p.close()

      const atlas=await phone()
      await goto(atlas.p,'?view=map&from=timeline')
      await ready(atlas.p)
      assert.equal(atlas.count(catalog),1)
      assert(await atlas.p.locator('.a-countries').isVisible())
      assert(!atlas.requests.some(u=>/\/(?:main|model|ride|lodge)-[^/]+\.js|\/global\/sites\/|\.glb$|(?:night|cloud|day-hd|tour|jump)-[^/]+\.webp/.test(u)),'Unexpected atlas resource '+atlas.requests)
      await atlas.snap('atlas')
      await clean(atlas.p)
      await atlas.p.waitForFunction(()=>localStorage.getItem('iskiing.saved.catalog'))
      await goto(atlas.p,'?view=search&q=惠斯勒')
      await ready(atlas.p)
      assert(await atlas.p.locator('[data-id=whistler]').isVisible())
      assert.equal(atlas.count(catalog),1)
      await atlas.p.locator('[data-id=whistler]').first().tap()
      await atlas.p.locator('.o-earth[data-earth=ready]').waitFor()
      assert.match(await atlas.p.locator('.e-pick').textContent(),/惠斯勒/)
      await atlas.p.close()

      const quiet=await phone()
      await quiet.p.addInitScript(()=>{
        const blocked=()=>{throw new DOMException('disabled','SecurityError')}
        for(const k of ['localStorage','caches','indexedDB'])Object.defineProperty(window,k,{get:blocked})
        Object.defineProperty(navigator,'connection',{value:{saveData:true,effectiveType:'2g'}})
      })
      await goto(quiet.p,'?view=earth')
      await ready(quiet.p)
      await quiet.p.waitForTimeout(1450)
      assert(!quiet.requests.some(u=>/-hd-|\.glb|\/global\//.test(u)))
      await goto(quiet.p,play)
      await ready(quiet.p)
      await quiet.p.locator('#ride').waitFor()
      await clean(quiet.p)
      assert.equal(quiet.count(kit),1)
      await quiet.p.close()

      // A constrained iPhone may expose only its WeChat network tag.
      const cellular=await phone('3G')
      await cellular.p.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:undefined}))
      await goto(cellular.p,'?from=singlemessage')
      await ready(cellular.p)
      await cellular.p.waitForTimeout(1250)
      assert(await cellular.p.evaluate(()=>window.snowLaunch.saving))
      assert(!cellular.requests.some(u=>/-hd-/.test(u)))
      await goto(cellular.p,'?view=resort&resort=yunding')
      await ready(cellular.p)
      await cellular.p.locator('body[data-quality=standard]').waitFor({state:'attached'})
      assert(!cellular.requests.some(u=>/\/detail-.*\.bin$/.test(u)))
      await cellular.p.close()
      const recovered=await phone()
      await recovered.p.route(/\/assets\/day-(?!hd-)[^/]+\.webp$/,r=>r.abort('failed'))
      await goto(recovered.p,'?view=earth')
      await recovered.p.locator('.o-earth[data-earth=ready]').waitFor()
      await recovered.p.locator('.o-earth[data-hd=ready]').waitFor()
      const hd=recovered.requests.filter(u=>u.includes('-hd-'))
      assert.equal(hd.length,3)
      assert(hd.every(u=>u.includes('-hd-mobile-')))
      const amount=await recovered.p.evaluate(()=>performance.getEntriesByType('resource')
        .filter(r=>r.name.includes('-hd-')).reduce((total,r)=>total+r.encodedBodySize,0))
      assert(amount<380000,'Too much data for the small globe')
      await recovered.p.close()

      const retry=await phone()
      let interrupted=0
      await retry.p.route(/\/global\/kits\.glb/,r=>++interrupted===1?r.abort('connectionreset'):r.continue())
      await goto(retry.p,play)
      await ready(retry.p)
      assert.equal(interrupted,2)
      assert.equal(retry.count(ridge),1)
      assert.equal(retry.count('/global/cabins.glb'),0)
      assert((await clean(retry.p)).some(([,title,note])=>/中断/.test(title+note)))
      await retry.p.close()
      const script=await phone()
      await script.p.route(/\/assets\/index-[^/]+\.js$/,r=>r.abort('failed'))
      await goto(script.p,'?from=timeline')
      await script.p.locator('.load-again:visible').waitFor()
      assert.match(await script.p.locator('#loader strong').textContent(),/未能打开/)
      await script.p.close()
      assert.deepEqual(issues,[])
      console.log(label,'globe, changing hints, no eager atlas, kit reuse, damaged cache recovery, atlas reuse, private H5, Save-Data, WeChat 3G, phone textures, interrupted transport and JS fallback passed')
    }finally{await browser.close()}
  }
}finally{await site.close()}
