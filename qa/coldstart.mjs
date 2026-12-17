/** Measure two visits with a new on-disk HTTP cache. Connect only to our site or a loopback preview. */
import {chromium,webkit} from 'playwright'
import {strict as assert} from 'node:assert'
import {preview,workspace} from './service.mjs'

const live=process.argv.includes('--live')
const service=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const out=workspace('coldstart')
const query=process.env.TEST_QUERY||'?view=resort&resort=yunding&from=singlemessage'
console.log('Captures',out)
try{
  for(const engine of process.argv.includes('--both')?[chromium,webkit]:[chromium]){
    const mobile=engine===webkit?'iPhone; CPU iPhone OS 17_5 like Mac OS X':'Linux; Android 14; wv'
    const label=engine.name()
    const browser=await engine.launch({headless:true,...(engine===chromium?{channel:process.env.BROWSER_CHANNEL||'chrome'}:{})})
    try{
      const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:745},
        deviceScaleFactor:2,userAgent:`Mozilla/5.0 (${mobile}) AppleWebKit/605.1.15 Mobile MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN`})
      const errors=[]
      page.on('pageerror',err=>errors.push(String(err)))
      const logs=[]
      await page.addInitScript(()=>{
        window.phases=[]
        window.requests=()=>performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin+'/')).map(r=>[
          new URL(r.name).pathname.split('/').at(-1),...['startTime','responseStart','responseEnd','transferSize','encodedBodySize'].map(k=>Math.round(r[k]))])
        window.timing=()=>performance.getEntriesByType('navigation')[0]
        window.bytes=()=>window.requests().reduce((v,r)=>v+r[4],window.timing()?.transferSize||0)
        const observer=new MutationObserver(()=>{
          const load=document.querySelector('#loader')
          const text=load?.querySelector('strong')?.textContent
          if(text&&window.phases.at(-1)?.text!==text)window.phases.push({text,t:Math.round(performance.now())})
          if(document.body?.dataset.ready==='true'){
            observer.disconnect()
            window.boot={at:performance.now(),bytes:window.bytes()}
            requestAnimationFrame(()=>requestAnimationFrame(()=>{window.boot.drawn=performance.now()}))
          }
        })
        observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-ready']})
      })
      if(process.env.LIMIT_MBPS&&engine===chromium&&!live){
        const client=await page.context().newCDPSession(page)
        await client.send('Network.enable')
        await client.send('Network.emulateNetworkConditions',{offline:false,latency:Number(process.env.LATENCY||100),downloadThroughput:+process.env.LIMIT_MBPS*1e6/8,uploadThroughput:1e6})
      }
      for(const pass of ['cold','warm']){
        await page.goto(service.url+query,{waitUntil:'commit',timeout:45000})
        await page.locator('body[data-ready=true]').waitFor({state:'attached',timeout:55000})
        await page.waitForFunction(()=>window.boot?.drawn)
        // Count the entire initial viewport separately, including card artwork,
        // fonts and clouds which are allowed to finish after first interaction.
        await page.evaluate(async()=>{
          await document.fonts.ready
          if(['china','featured'].includes(document.body.dataset.view)){
            const first=[...document.images].filter(i=>i.loading!=='lazy'||i.getBoundingClientRect().top<innerHeight)
            await Promise.all(first.map(i=>i.decode()))
          }
          if(document.body.dataset.view==='earth'){
            const bg=[...document.querySelectorAll('.e-thumbnail')].map(el=>getComputedStyle(el).backgroundImage)
            await Promise.all(bg.map(src=>new Promise(resolve=>{
              const match=src.match(/url\(["']?([^"'()]+)["']?\)/)
              if(!match)return resolve()
              const i=new Image()
              i.onload=i.onerror=resolve
              i.src=match[1]
            })))
          }
        })
        await page.waitForLoadState('load')
        const report=await page.evaluate(()=>{
          const n=window.timing(),requests=window.requests()
          const extra=label=>/-hd-|^detail-/.test(label)
          return {ttfb:Math.round(n.responseStart),firstPaint:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),
            visible:Math.round(performance.now()),ready:Math.round(window.boot.at),drawn:Math.round(window.boot.drawn),bytesAtReady:window.boot.bytes,
            bytes:requests.reduce((v,r)=>v+(extra(r[0])?0:r[4]),n.transferSize||0),phases:window.phases,requests}
        })
        logs.push(report)
        console.log(label,pass,JSON.stringify(report))
        await page.screenshot({path:out+'/'+label+'-'+pass+'.png'})
        if(pass==='cold'){
          await page.waitForFunction(()=>!document.querySelector('[data-sharpening]'),null,{timeout:35000})
          await page.goto('about:blank')
        }
      }
      assert.deepEqual(errors,[])
      console.log(label,'cold/warm ms | bytes',logs.map(r=>[r.ready,r.bytes]))
    }finally{await browser.close()}
  }
}finally{await service.close()}
