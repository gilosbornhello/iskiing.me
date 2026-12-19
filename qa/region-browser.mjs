/** Check the actual release HTML and launcher on two mobile browser engines.
 * With --live all documents come from the public site's direct connection.
 * Local tests supply only the variant already selected by the Nginx test. */
import { chromium, webkit, devices } from 'playwright'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { preview } from './service.mjs'

const live=process.argv.includes('--live')
const site=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const langs=['zh','en','ja','es','ar']
const field='iskiing.language'
const labels={zh:null,en:'Loading…',ja:'読み込み中…',es:'Cargando…',ar:'جارٍ التحميل…'}
const test=async(driver,device)=>{
  const browser=await driver.launch(driver===chromium?{channel:'chrome'}:{})
  let hint
  const failures=[]
  const profile=devices[device]
  async function pageFor(locale,disabled=false){
    const page=await browser.newPage({...profile,deviceScaleFactor:1,locale,userAgent:profile.userAgent+' MicroMessenger/8.0.60 NetType/WIFI'})
    page.setDefaultTimeout(live?80000:26000)
    page.on('pageerror',e=>failures.push(e.message))
    page.on('request',r=>{
      const url=new URL(r.url())
      if(url.protocol.startsWith('http')&&url.origin!==new URL(site.url).origin)failures.push('external request '+url.hostname)
    })
    page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+new URL(r.url()).pathname)})
    await page.addInitScript(disabled=>{
      if(disabled)Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage disabled','SecurityError')}})
      // Observe the initial, pre-module label without influencing language resolution.
      const obs=new MutationObserver(changes=>{
        for(const rec of changes)if(rec.target.id==='loader'&&rec.target.dataset.initial){
          window.early=rec.target.dataset.initial
          obs.disconnect()
        }
      })
      obs.observe(document,{subtree:true,attributeFilter:['data-initial']})
    },disabled)
    if(!live)await page.route('**/*',route=>{
      const req=route.request(),path=new URL(req.url()).pathname
      if(req.isNavigationRequest()&&['/','/carve/'].includes(path)){
        const name='dist'+path+'index'+(hint?'.'+hint:'')+'.html'
        return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:readFileSync(name)})
      }
      return route.continue()
    })
    return page
  }
  const open=async(page,path)=>{
    const response=await page.goto(site.url+path,{waitUntil:'domcontentloaded'})
    assert.equal(response.status(),200)
    assert(!response.headers()['set-cookie'])
    await page.locator('body[data-ready=true]').waitFor()
    const info=await page.evaluate(()=>({
      lang:document.documentElement.lang.split('-')[0],dir:document.dir,
      region:document.documentElement.dataset.regionLang||'',early:window.early||null,
      overflow:document.documentElement.scrollWidth-innerWidth,
    }))
    if(live&&hint===undefined)hint=info.region
    assert.equal(info.region,hint)
    return info
  }
  const expect=(data,lang)=>{
    assert.equal(data.lang,lang)
    assert.equal(data.dir,lang==='ar'?'rtl':'ltr')
    assert.equal(data.early,labels[lang])
    assert(data.overflow<=1)
  }
  const menu='.e-tools [data-lang-slot] select'
  const switchTo=async(page,code,expected)=>{
    await Promise.all([
      page.waitForURL(u=>u.searchParams.get('lang')===(code==='auto'?null:code),{waitUntil:'domcontentloaded'}),
      page.locator(menu).selectOption(code)
    ])
    await page.locator('body[data-ready=true]').waitFor()
    assert.equal(await page.locator(menu).inputValue(),code)
    assert.equal(await page.evaluate(()=>document.documentElement.lang.split('-')[0]),expected)
  }
  const stored=page=>page.evaluate(k=>localStorage.getItem(k),field)
  try{
    const page=await pageFor('es-MX')
    for(const region of live?[undefined]:[...langs,'']){
      hint=region
      const info=await open(page,'?from=singlemessage&isappinstalled=0')
      expect(info,hint||'es')
      assert.equal(await stored(page),null)
      assert.equal(await page.locator(menu).inputValue(),'auto')
      assert(!new URL(await page.locator('[data-go=ski]').getAttribute('href'),site.url).searchParams.has('lang'))
    }
    if(!live)hint='ja'
    const choice=hint==='ar'?'en':'ar'
    await switchTo(page,choice,choice)
    assert.equal(await stored(page),choice)
    assert.equal(new URL(page.url()).searchParams.get('from'),'singlemessage')
    if(!live)hint='zh'
    expect(await open(page,'?from=timeline'),choice)
    expect(await open(page,'?lang=ja-JP&from=singlemessage'),'ja')
    assert.equal(await stored(page),choice,'a shared URL must not replace a saved preference')
    await page.locator('.e-facts').tap()
    await page.waitForSelector('body[data-view=world][data-ready=true]')
    assert.equal(new URL(page.url()).searchParams.get('lang'),'ja')
    expect(await open(page,'?lang=unknown'),choice)
    await switchTo(page,'auto',hint||'es')
    assert.equal(await stored(page),null)
    expect(await open(page,'?view=earth'),hint||'es')
    await page.close()
    const blocked=await pageFor('fr-FR',true)
    if(!live)hint=''
    expect(await open(blocked,'?from=singlemessage'),hint||'en')
    if(!live)hint='es'
    expect(await open(blocked,'?view=earth'),hint||'en')
    await switchTo(blocked,'ja','ja')
    expect(await open(blocked,'carve/?from=timeline&lang=es'),'es')
    assert.equal(new URL(blocked.url()).searchParams.get('lang'),'es')
    assert.equal(new URL(blocked.url()).searchParams.get('route'),'8C')
    await blocked.close()
    assert.deepEqual(failures,[])
    console.log(driver.name(),live?'production hint '+(hint||'browser fallback'):'all 5 regional languages + fallback','loader, override, travel, reset, disabled storage, WeChat, /carve/ passed')
  }finally{await browser.close()}
}
try{
  await test(chromium,'Pixel 7')
  await test(webkit,'iPhone 14')
}finally{await site.close()}
