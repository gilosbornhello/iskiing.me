/** Run after a site build, or with SITE pointing at the local dev server.
 * Uses fictional fixture data and rejects any attempts to send it elsewhere. */
import { strict as assert } from 'node:assert'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium, webkit, devices } from 'playwright'
import { preview, workspace } from './service.mjs'

const live=process.argv.includes('--live')
const site=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const out=process.env.BUDDY_WORK||workspace('buddy')
const labels={zh:'滑雪搭子',en:'Ski buddies',ja:'スノー仲間',es:'Compañeros de nieve',ar:'رفاق التزلج'}
const axe=await readFile('node_modules/axe-core/axe.min.js','utf8')
const errors=[]
const local=new URL(site.url).origin
await mkdir(out,{recursive:true})
let checks=0

async function run(browser,engine,language,width,height,{phone=true,fallback=false,full=false}={}){
  const trial=`${engine}-${width}-${language}`+(fallback?'-fallback':'')
  const mobile=engine==='webkit'?devices['iPhone 14']:devices['Pixel 7']
  const page=await browser.newPage({
    ...(phone?{userAgent:mobile.userAgent+' MicroMessenger/8.0.60 NetType/WIFI',isMobile:true,hasTouch:true}:{}),
    viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce',
  })
  page.setDefaultTimeout(live?60000:6500)
  page.on('pageerror',e=>errors.push([trial,e.message]))
  page.on('response',r=>{if(r.status()>=400)errors.push([trial,r.status(),new URL(r.url()).pathname])})
  page.on('console',m=>{if(m.type()==='error')errors.push([trial,m.text().slice(0,160)])})
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin!==local||req.method()!=='GET'||/\/(?:global\/sites|api)\/|\/three.*\.js$/i.test(url.pathname)){
      errors.push([trial,'Unexpected network access',req.method(),url.pathname])
      return route.abort()
    }
    return route.continue()
  })
  if(fallback)await page.addInitScript(()=>{
    if('HTMLDialogElement' in window)Object.defineProperty(HTMLDialogElement.prototype,'showModal',{value:undefined})
  })
  const query='?view=buddy&lang='+language
  const find=sel=>page.locator(sel)
  const action=name=>find(`[data-b="${name}"]`).first()
  const tap=async name=>{
    const el=action(name)
    if(phone)await el.tap()
    else await el.click()
  }
  const shot=s=>page.screenshot({path:`${out}/${trial}-${s}.png`})
  const count=sel=>find(sel).count()
  const gone=async sel=>assert.equal(await count(sel),0,trial+' unexpectedly contains '+sel)
  const agree=async()=>{
    assert(await action('confirm').isDisabled())
    await find('[name=agree]').check()
    assert(await action('confirm').isEnabled())
    await tap('confirm')
  }
  const audit=async(stage,accessibility=false)=>{
    const issues=await page.evaluate(()=>{
      const visible=document.querySelector('dialog[open]')||document.querySelector('.b-hub')
      const targets=[document.documentElement,visible,...visible.querySelectorAll('button,select,.b-card,.b-choice,.b-letter,.b-actions,.b-sim,.b-check')]
      return targets.filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2)
        .map(el=>[el.tagName,el.className,el.scrollWidth,el.clientWidth])
    })
    if(issues.length)errors.push([trial,stage,issues])
    if(full||issues.length)await shot(stage)
    if(accessibility&&engine==='chromium'){
      const violations=await page.evaluate(async()=>{
        const {violations}=await window.axe.run(document,{runOnly:{
          type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa'],
        }})
        return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>n.target)])
      })
      if(violations.length)errors.push([trial,stage,violations])
    }
    checks++
  }
  try{
    await page.goto(new URL(query,site.url).href)
    await find('body[data-view="buddy"][data-ready="true"] [data-lang-slot] select').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    if(engine==='chromium')await page.evaluate(axe)
    assert.equal(await find('h1').innerText(),labels[language])
    assert.equal(await find('html').getAttribute('dir'),language==='ar'?'rtl':'ltr')
    if(phone)assert.equal(await find('html').getAttribute('data-wechat'),'true')
    assert.equal(await find('[data-lang-slot] select').inputValue(),language)
    assert.equal(await count('[data-rider]'),3)
    assert(await find('#loader').isHidden())
    await gone('input:not([type=checkbox]),textarea,.b-contact,dl')
    await audit('browse',full)
    await tap('edit')
    await audit('edit',full)
    if(fallback)assert.equal(await find('dialog').getAttribute('aria-modal'),'true')
    await find('select[name=slot]').selectOption('sunPM')
    await find('select[name=level]').selectOption('beginner')
    await find('[value=carving]').uncheck()
    await find('[value=photos]').uncheck()
    assert(await action('confirm').isDisabled())
    for(const tag of ['carving','photos','coffee'])await find('[value='+tag+']').check()
    assert(await find('[value=views]').isDisabled())
    await tap('confirm')
    await gone('[data-rider]')
    await audit('empty')
    await tap('sample')
    assert.equal(await count('[data-rider]'),3)
    await tap('agent')
    await gone('[data-rider]')
    await audit('permission',full)
    await tap('grant')
    await audit('shortlist')
    await tap('revoke')
    assert.equal(await action('manual').getAttribute('aria-pressed'),'true')
    await tap('agent')
    await tap('grant')
    await tap('invite')
    await audit('invite',full)
    await agree()
    await audit('pending')
    await gone('#b-contact,#b-details,dl')
    await tap('responseYes')
    await audit('match',full)
    await gone('.b-contact,dl')
    if(full){
      await tap('checkout')
      await audit('checkout',true)
      await tap('confirm')
      assert.equal(await count('dl dd'),3)
      await audit('details')
    }
    const channel=full?'whatsapp':'wechat'
    await tap(channel)
    await audit('consent',full)
    await agree()
    await gone('.b-contact')
    await audit('waiting')
    await tap('answerYes')
    assert.equal(await count('.b-contact bdi[dir=ltr]'),2)
    await audit('shared',full)
    assert.equal(new URL(page.url()).search,query)
    await gone('a[href^=http],a[href^=tel]')
    await tap('cancelShare')
    await gone('.b-contact,[data-b=wechat],[data-b=whatsapp]')
    if(full){
      await tap('withdrawProfile')
      await gone('dl,[data-b=checkout]')
      await audit('withdrawn')
    }
    await tap('report')
    await audit('report',full)
    await find('select[name=reason]').selectOption('harassment')
    await tap('confirm')
    await gone('#b-contact,#b-details,#b-match')
    assert.equal(await count('[data-rider]'),2)
    await audit('reported')
    await tap('reset')
    await tap('confirm')
    assert.equal(await count('[data-rider]'),3)
    if(full){
      await tap('invite')
      await agree()
      await tap('responseNo')
      assert.equal(await count('[data-rider]'),2)
      await tap('invite')
      await agree()
      await tap('responseYes')
      await tap('wechat')
      await agree()
      await tap('answerNo')
      await gone('.b-contact,[data-b=wechat],[data-b=whatsapp]')
      await tap('end')
      await tap('confirm')
      assert.equal(await count('[data-rider]'),1)
      await tap('skip')
      await gone('[data-rider]')
      await tap('restore')
      assert.equal(await count('[data-rider]'),1)
      await tap('report')
      await tap('block')
      await gone('[data-rider]')
    }
    if(!phone||fallback){
      await tap('edit')
      await page.keyboard.press('Shift+Tab')
      assert(await find('#b-confirm').evaluate(el=>document.activeElement===el))
      await page.keyboard.press('Escape')
      await find('dialog').waitFor({state:'hidden'})
      await page.waitForSelector('[data-b=edit]:focus')
    }
    const next=language==='zh'?'ar':'zh'
    await find('[data-lang-slot] select').selectOption(next)
    await page.waitForURL('**/?view=buddy&lang='+next)
    await find('.b-hub h1').waitFor()
    assert.equal(await find('h1').innerText(),labels[next])
    assert.equal(await count('[data-rider]'),3)
    console.log(trial,'ok')
  }catch(e){
    await shot('failure')
    console.log(trial,'failed',JSON.stringify(errors.slice(-4)))
    throw e
  }finally{await page.close()}
}

try{
  for(const engine of ['chromium','webkit']){
    const browser=await(engine==='webkit'?webkit.launch():chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'}))
    try{
      await run(browser,engine,'zh',390,844,{full:true})
      await run(browser,engine,'ar',375,812,{full:true})
      await run(browser,engine,'es',320,640)
      await run(browser,engine,'ja',844,390)
      await run(browser,engine,'en',1360,900,{phone:false})
      if(engine==='chromium')await run(browser,engine,'en',360,760,{fallback:true})
    }finally{await browser.close()}
  }
  assert.deepEqual(errors,[])
  console.log(`${checks} layout checks passed. Screenshots in ${out}`)
}finally{await site.close()}
