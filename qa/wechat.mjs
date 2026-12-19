/** Deliberately run in two engines with handset metrics and WeChat-shaped URLs.
 * No account, native bridge, credentials, full screen or browser clipboard required.
 * This test exercises the H5 surface. It cannot certify delivery inside a real chat. */
import {strict as assert} from 'node:assert'
import {chromium,webkit} from 'playwright'
import {preview,workspace} from './service.mjs'
const production=process.argv.includes('--live')
const service=production?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const out=workspace('webview')
const errors=[]
console.log('Captures',out)
const targets=[
  [chromium,393,754,'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240505.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.126 Mobile Safari/537.36 XWEB/126 MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN'],
  [webkit,390,735,'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN']
]
try{
  for(const [engine,width,height,userAgent] of targets){
    const label=engine.name()
    const browser=await engine.launch({...(engine===chromium?{channel:process.env.BROWSER_CHANNEL||'chrome'}:{}),headless:true})
    try{
      const page=await browser.newPage({userAgent,viewport:{width,height},screen:{width,height:height+92},
        isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'})
      page.setDefaultTimeout(26000)
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,'clipboard',{get:()=>undefined})
        Object.defineProperty(document,'fullscreenEnabled',{get:()=>false})
        document.addEventListener('securitypolicyviolation',e=>console.error('CSP',e.violatedDirective,e.blockedURI))
      })
      const capture=name=>page.screenshot({path:`${out}/${label}-${name}.png`})
      const button=name=>page.locator(`button[data-action="${name}"]:visible`).first()
      const gear=async name=>assert.equal(await button(name).getAttribute('aria-pressed'),'true')
      const visit=async path=>{
        const t=performance.now()
        const response=await page.goto(service.url+path,{waitUntil:'domcontentloaded'})
        assert(response.ok())
        await page.locator('body[data-ready=true],.error').first().waitFor()
        if(await page.locator('.error').count())throw Error(await page.locator('.error').innerText())
        console.log(label,path.split('&').slice(0,2).join('&'),Math.round(performance.now()-t)+'ms')
      }
      page.on('pageerror',e=>errors.push(label+' '+e.message))
      page.on('response',r=>{if(r.status()>=400)errors.push(label+' '+r.status()+' '+r.url())})
      page.on('request',r=>{if(!r.url().startsWith(service.url)&&! /^(data:|blob:)/.test(r.url()))errors.push('Non-site request '+r.url())})
      page.on('console',m=>{if(m.type()==='error'||m.text().includes('Shader Error'))errors.push(label+' '+m.text().slice(0,180))})
      try{
        if(!process.argv.includes('--legacy')){
          await visit('?from=singlemessage&isappinstalled=0')
          await page.locator('.o-earth[data-earth=ready]').waitFor()
          await capture('globe')
          await page.locator('.e-footer a[href*="view=resort"]').tap()
        }else await visit('?view=resort&resort=yunding&from=singlemessage&isappinstalled=0')
        await button('screening').waitFor()
        await capture('home')
        await button('screening').tap()
        await button('board').tap()
        await gear('board')
        await visit('?view=ski&resort=yunding&route=1A&gear=board&at=.245&paused=0&from=groupmessage&isappinstalled=0#wechat_redirect')
        const progress=page.locator('#journey-progress')
        const moving=async()=>page.waitForFunction(before=>document.querySelector('#journey-progress').value!==before,await progress.inputValue())
        await moving()
        await button('play').tap()
        const position=await progress.inputValue()
        await gear('board')
        await button('skis').tap()
        await gear('skis')
        assert.equal(await progress.inputValue(),position)
        await button('eye').tap()
        await page.locator('body[data-eye=true]').waitFor()
        await page.setViewportSize({width:height+22,height:width-46})
        await page.waitForFunction(()=>document.querySelector('#stage').width>document.querySelector('#stage').height)
        await capture('landscape')
        await button('board').tap()
        await gear('board')
        await page.keyboard.press('b')
        await gear('skis')
        await page.keyboard.press('Shift+b')
        await gear('skis')
        await button('board').tap()
        await button('moment').tap()
        const link=page.locator('.manual-copy input[readonly]')
        await link.waitFor()
        const language=await page.locator('html').getAttribute('lang')
        const labels={'zh-CN':'跟拍链接',en:'Follow-camera link',ja:'追走リンク',es:'Enlace de seguimiento',ar:'رابط المتابعة'}
        assert.equal(await link.getAttribute('aria-label'),labels[language])
        const q=new URL(await link.inputValue()).searchParams
        assert.equal(q.get('gear'),'board')
        assert.equal(q.get('camera'),'eye')
        assert.equal(q.get('from'),null)
        await button('modal-close').tap()
        await page.setViewportSize({width,height})
        await page.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'))})
        await button('play').tap()
        await moving()
        await capture('portrait')
        await visit('?view=plan&resort=yunding&route=HP&from=timeline')
        assert.equal(await page.locator('.sheet-row').count(),45)
        if(!process.argv.includes('--skip-fallback')){
          await page.addInitScript(()=>{
            const ctx=HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext=function(kind,...args){
              return kind==='webgl2'?null:ctx.call(this,kind,...args)
            }
          })
          await visit('?view=ski&resort=yunding&route=1A&from=singlemessage')
          await page.locator('body[data-view=plan] .map-fallback').waitFor()
          await page.locator('.sheet-row[data-trace="HP"]').tap()
          assert.equal(await page.locator('.sheet-row[data-trace="HP"]').getAttribute('aria-pressed'),'true')
          await capture('2d')
        }
        console.log(label,'H5, touch/gear/eye/rotation/share/resume and 45 routes passed')
      }catch(e){await capture('error');console.error(errors);throw e}
    }finally{await browser.close()}
  }
}finally{await service.close()}
assert.deepEqual(errors,[])

