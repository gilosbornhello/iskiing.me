/** Headless, isolated checks of the public resort controls. No remote requests,
 * privileged renderer state, real browser profiles, external maps or posting. */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { preview } from './service.mjs'

const out = join(process.env.OSSTACK_SCRATCH_ROOT || join(tmpdir(),'osstack'),'iskiing-lodge-v2','browser')
await mkdir(out,{recursive:true})
async function local() {
  if (process.env.SITE) return preview()
  const server = await createServer({cacheDir:join(out,'cache'),logLevel:'warn',
    server:{host:'127.0.0.1',port:5195,watch:null,hmr:false,open:false}})
  await server.listen()
  return {url:server.resolvedUrls.local[0],close:() => server.close()}
}
const host = await local()
const errors = []
const reference = new URL(host.url)
const url = (id='chongli',tail='') => new URL('?view=mountain&resort='+id+tail,host.url).href
const select = (action,value,scope='.lod') =>
  scope+' [data-lod="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+':visible'
const action = (p,key,value,scope) => p.locator(select(key,value,scope)).last()
const click = (p,key,value,scope) => action(p,key,value,scope).click()
const field = (p,name) => p.locator('[data-field="'+name+'"]')
const ready = p => p.locator('body[data-ready="true"] .lod:visible').waitFor({timeout:30000})
async function open(p,target=url()) {
  assert.equal(new URL(target).origin,reference.origin)
  await p.goto(target,{waitUntil:'domcontentloaded',timeout:30000})
  await ready(p)
}
async function page(browser,viewport,mobile=false) {
  const p = await browser.newPage({viewport,reducedMotion:'reduce',deviceScaleFactor:1,
    ...(mobile ? {hasTouch:true,isMobile:true,
      userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50'} : {})})
  p.setDefaultTimeout(9500)
  await p.addInitScript(simulatedLegacy => {
    for (const property of ['share','clipboard'])
      Object.defineProperty(navigator,property,{configurable:true,value:undefined})
    if (simulatedLegacy && typeof HTMLDialogElement!=='undefined')
      Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:undefined})
  },mobile)
  p.on('pageerror',error => errors.push('page '+error.message))
  p.on('response',r => { if (r.status()>=400) errors.push(r.status()+' '+r.url()) })
  p.on('console',msg => { if (msg.type()==='error') errors.push(msg.text().slice(0,220)) })
  await p.route('**/*',r => {
    const target = new URL(r.request().url())
    if (/^(blob|data|about):$/.test(target.protocol) || target.origin===reference.origin) return r.continue()
    errors.push('Unexpected external request '+target.origin)
    return r.abort()
  })
  return p
}
async function shot(p,label) {
  await p.waitForTimeout(340)
  const info = await p.evaluate(() => {
    const visible = Array.from(document.querySelectorAll('.lod button')).filter(el => el.offsetWidth)
    return {
      width:document.documentElement.scrollWidth-innerWidth,
      unlabeled:visible.filter(el => !(el.textContent.trim()||el.getAttribute('aria-label'))).length,
      overflow:visible.filter(el => {
        const rect = el.getBoundingClientRect()
        return (rect.left < -1 || rect.right > innerWidth+1) && !el.closest('.lod-filter')
      }).map(el => el.dataset.lod),
      pins:document.querySelectorAll('.lod-pin:not([hidden])').length,
    }
  })
  const image = await p.screenshot({path:join(out,label+'.jpg'),type:'jpeg',quality:89})
  assert(image.length>8500,label+' unexpectedly empty')
  assert(info.width<2,label+' horizontal overflow')
  assert.equal(info.unlabeled,0,label+' unnamed button')
  assert.deepEqual(info.overflow,[],label+' controls out of bounds')
  return info
}
async function audit(p,label) {
  if (process.env.AXE==='0') return
  // Run the local audit in the automation context without relaxing site CSP.
  await p.evaluate(await readFile('node_modules/axe-core/axe.min.js','utf8'))
  const issues = await p.evaluate(async () => (await axe.run('.lod')).violations
    .filter(r => r.impact==='critical'||r.impact==='serious')
    .map(r => [r.id,r.nodes.map(node => [node.target,node.failureSummary]).slice(0,4)]))
  if (issues.length) {
    await writeFile(join(out,label+'-accessibility.json'),JSON.stringify(issues,null,2))
    errors.push(label+' '+issues.map(r => r[0]).join(', '))
  }
}
async function share(p) {
  await click(p,'share')
  const link = new URL(await p.locator('.lod-modal textarea').inputValue())
  assert.equal(link.origin,reference.origin)
  assert.equal(link.searchParams.get('view'),'mountain')
  await click(p,'close')
  return link
}
async function launch(p,command,screen) {
  await Promise.all([p.waitForURL(u => u.searchParams.get('view')===screen,{waitUntil:'domcontentloaded'}),click(p,command)])
  await p.locator('body[data-ready="true"] #rd-route').waitFor({timeout:30000})
  return new URL(p.url()).searchParams
}

async function resort(browser) {
  const p = await page(browser,{width:1440,height:900})
  await open(p)
  assert((await shot(p,'desktop')).pins>=8)
  await audit(p,'desktop')
  await click(p,'favorite')
  assert.equal(await action(p,'favorite').getAttribute('aria-pressed'),'true')
  await click(p,'level','easy')
  assert.equal(await p.locator('.lod-row:not([data-grade=easy])').count(),0)
  await click(p,'level','all')
  await field(p,'sort').selectOption('long')
  await field(p,'query').fill('向日葵')
  const matches = await p.locator('.lod-row').allTextContents()
  assert(matches.length && matches.every(t => t.includes('向日葵')))
  await click(p,'pick','8C','.lod-results')
  await click(p,'save-line')
  await click(p,'gear')
  await click(p,'start',undefined,'.lod-selection')
  const chart = p.locator('[data-elevation]')
  const rect = await chart.boundingBox()
  await chart.click({position:{x:rect.width*.42,y:rect.height/2}})
  assert(Math.abs(Number(await field(p,'at').inputValue())-420)<6)
  const link = await share(p)
  assert(Math.abs(Number(link.searchParams.get('at'))-.42)<.006)
  assert.equal(link.searchParams.get('gear'),'skis')
  await open(p,link.href)
  assert.equal(await action(p,'favorite').getAttribute('aria-pressed'),'true')
  assert.equal(await action(p,'save-line').getAttribute('aria-pressed'),'true')
  await shot(p,'elevation')
  await audit(p,'elevation')
  await action(p,'weather').focus()
  await p.keyboard.press('Enter')
  await action(p,'snow').focus()
  await p.keyboard.press('Enter')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.lod),'snow')
  await p.keyboard.press('Escape')
  await p.locator('.lod-modal[open]').waitFor({state:'hidden'})
  await p.waitForFunction(() => document.activeElement.dataset.lod==='weather')
  await click(p,'back')
  await field(p,'sort').selectOption('saved')
  assert.equal(await p.locator('.lod-row').count(),1)
  await click(p,'tab','lifts')
  assert.equal(await p.locator('.lod-row').count(),16)
  await click(p,'pick','LY1','.lod-results')
  await click(p,'start',undefined,'.lod-selection')
  assert.equal(await p.locator('.lod-launch [data-lod=race]').count(),0)
  const lift = await launch(p,'run','play')
  assert.equal(lift.get('route'),'LY1')
  await open(p,url('chongli','&route=8C&at=0'))
  const race = await launch(p,'race','race')
  assert.equal(race.get('route'),'8C')
  await p.close()
  console.log('Desktop filters, saved state, share, lift and race passed')
}

async function itinerary(browser) {
  const p = await page(browser,{width:1280,height:795})
  await open(p)
  await click(p,'planner')
  assert.equal(await p.locator('.lod-proposals>button').count(),3)
  await click(p,'limit','1')
  assert.equal(await field(p,'via').count(),0)
  await click(p,'limit','2')
  await click(p,'plan-mode','custom')
  await field(p,'from').selectOption('5A')
  await p.locator('[data-lod=add]').filter({hasText:'3A'}).first().click()
  assert.equal(await p.locator('.lod-steps li').count(),2)
  await click(p,'limit','3')
  assert.equal(await p.locator('.lod-steps li').count(),2)
  await click(p,'remove')
  assert.equal(await p.locator('.lod-steps li').count(),1)
  await click(p,'plan-mode','free')
  await field(p,'from').selectOption('8C')
  const free = await share(p)
  assert.equal(free.searchParams.get('mode'),'free')
  assert.equal(free.searchParams.has('plan'),false)
  await click(p,'back')
  await click(p,'planner')
  await field(p,'from').selectOption('01')
  await field(p,'to').selectOption('8C')
  assert((await p.locator('.lod-steps').innerText()).includes('站间接续'))
  const through = await share(p)
  assert.equal(through.searchParams.get('plan').split(',').filter(l => l.startsWith('L')).length,2)
  await open(p,through.href)
  assert.equal(await field(p,'from').inputValue(),'01')
  assert.equal(await field(p,'to').inputValue(),'8C')
  await click(p,'limit','3')
  assert.equal(await field(p,'to').inputValue(),'8C')
  await click(p,'back')
  await click(p,'gates')
  await click(p,'cross','WY')
  assert.equal(await field(p,'via').inputValue(),'WY')
  await field(p,'from').selectOption('01-2')
  await field(p,'to').selectOption('3A')
  await field(p,'until').focus()
  await field(p,'until').press('Home')
  assert.equal(await field(p,'until').inputValue(),'1')
  await p.keyboard.press('End')
  assert.equal(await field(p,'until').inputValue(),'100')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await field(p,'until').inputValue(),'99')
  const legs = await p.locator('.lod-steps li').count()
  assert(legs>=4)
  await click(p,'step','1','.lod-steps')
  await click(p,'reset')
  assert.equal(await p.locator('.lod-steps li').count(),legs)
  assert.equal(await field(p,'until').inputValue(),'99')
  await field(p,'autopilot').check()
  await audit(p,'itinerary')
  await shot(p,'itinerary')
  const link = await share(p)
  const code = link.searchParams.get('plan')
  assert(code.includes('WY~'))
  assert.equal(Number(link.searchParams.get('until')),.99)
  assert(code.endsWith('~99000'))
  assert.equal(code.split(',').length,legs)
  await open(p,link.href)
  assert.equal(await field(p,'to').inputValue(),'3A')
  assert.equal(await field(p,'until').inputValue(),'99')
  assert.equal(await field(p,'via').inputValue(),'WY')
  assert.equal(await field(p,'autopilot').isChecked(),true)
  const game = await launch(p,'go-plan','play')
  assert.equal(game.get('auto'),'1')
  assert.equal(game.get('plan'),code)
  assert.equal(game.get('route'),'01-2')
  assert.equal(await p.locator('#rd-leg').innerText(),'1 / '+legs+' 段')
  await p.close()
  console.log('Custom, free, guided, saved itinerary and ride hand-off passed')
}
async function mobile(browser,engine) {
  const p = await page(browser,{width:390,height:844},true)
  await open(p)
  assert.equal(await p.locator('html').getAttribute('data-wechat'),'true')
  assert((await shot(p,engine+'-portrait')).pins>=2)
  await click(p,'collapse')
  await shot(p,engine+'-overview')
  await click(p,'collapse')
  await field(p,'query').fill('向日葵')
  const vv = (height,offsetTop) => p.evaluate(([h,y]) => {
    for (const [key,value] of Object.entries({height:h,offsetTop:y})) {
      if (value===undefined) delete visualViewport[key]
      else Object.defineProperty(visualViewport,key,{configurable:true,value})
    }
    visualViewport.dispatchEvent(new Event('resize'))
  },[height,offsetTop])
  for (const [height,offset] of [[430,128],[211,0]]) {
    await vv(height,offset)
    await p.locator('.lod[data-keyboard='+(height<290?'compact':'open')+']').waitFor()
    for (const locator of [field(p,'query'),action(p,'search-done'),p.locator('.lod-row').first()]) {
      const rect = await locator.boundingBox()
      assert(rect && rect.y>=offset && rect.y+rect.height<=height+offset)
    }
    await shot(p,engine+'-keyboard-'+height)
  }
  await click(p,'search-done')
  await vv(undefined,undefined)
  await p.locator('.lod[data-keyboard]').waitFor({state:'hidden'})
  await field(p,'query').fill('')
  await field(p,'query').press('Enter')
  assert(!await field(p,'query').evaluate(el => el===document.activeElement))
  await click(p,'weather')
  assert.equal(await p.locator('.lod-modal.basic-dialog[open]').count(),1)
  await click(p,'time','sunset')
  await click(p,'snow')
  await click(p,'close')
  assert.equal(await p.locator('body').getAttribute('data-time'),'sunset')
  await click(p,'gates')
  await click(p,'gate','YW')
  await shot(p,engine+'-bridge')
  await click(p,'start',undefined,'.lod-selection')
  const bridge = await share(p)
  assert.equal(bridge.searchParams.get('route'),'YW')
  assert.equal(bridge.searchParams.get('snow'),'1')
  await click(p,'back')
  await click(p,'planner')
  await click(p,'target','from')
  await p.locator('.lod-target').waitFor()
  await action(p,'pick','8C','.lod-pins').tap()
  assert.equal(await field(p,'from').inputValue(),'8C')
  await click(p,'target','to')
  await click(p,'cancel-target')
  assert.equal(await field(p,'from').inputValue(),'8C')
  await shot(p,engine+'-planner')
  await click(p,'back')
  await click(p,'tab','places')
  await field(p,'place-side').selectOption('genting')
  await field(p,'query').fill('金花阁')
  await click(p,'place','jinhua','.lod-results')
  assert.equal(await p.locator('.lod-coords').count(),1)
  await p.waitForFunction(() => performance.getEntriesByType('resource').some(r => new URL(r.name).pathname==='/lodge/chongli.json'))
  await shot(p,engine+'-jinhua')
  await click(p,'navigate')
  const href = await p.locator('.lod-modal a[href*=amap]').getAttribute('href')
  assert(new URL(href).searchParams.get('keyword').includes('金花阁'))
  await click(p,'close')
  await click(p,'back')
  await field(p,'query').fill('万岚')
  await field(p,'place-side').selectOption('wanlong')
  await click(p,'place','coffee','.lod-results')
  assert.equal(await p.locator('.lod-coords').count(),0)
  await click(p,'navigate')
  assert.equal(await p.locator('.lod-modal .lod-coord-text').count(),0)
  assert((await p.locator('.lod-modal').innerText()).includes('只按名称'))
  await click(p,'close')
  await click(p,'back')
  await click(p,'tab','guide')
  await click(p,'side','genting')
  assert(await p.locator('.lod-guide').innerText().then(t => t.includes('租雪具')))
  const food = p.locator('.lod-guide details').filter({hasText:'山顶和酒店'})
  await food.locator('summary').click()
  await click(p,'place','jinhua','.lod-guide')
  assert((await action(p,'back').innerText()).includes('指南'))
  await click(p,'back')
  assert(await food.evaluate(el => el.open))
  assert.equal(await p.locator('.lod').getAttribute('data-size'),'expanded')
  await audit(p,engine+'-guide')
  await shot(p,engine+'-guide')
  await click(p,'tab','runs')
  for (const [width,height] of [[844,390],[568,320],[320,568],[375,667],[768,1024]]) {
    await p.setViewportSize({width,height})
    await shot(p,engine+'-'+width)
  }
  await p.setViewportSize({width:390,height:844})
  await click(p,'area','wanlong')
  await p.waitForURL(u => u.searchParams.get('resort')==='wanlong')
  await ready(p)
  await click(p,'gates')
  await click(p,'cross','YW')
  await p.waitForURL(u => u.searchParams.get('resort')==='chongli')
  await ready(p)
  assert.equal(await field(p,'via').inputValue(),'YW')
  await p.close()
  console.log(engine+' mobile simulated in-app browser, orientation, destinations and two-resort switch passed')
}

async function tour(browser,engine) {
  const p = await page(browser,{width:375,height:745},true)
  const stops = ['hemu','beidahu','niseko','zermatt','trois-vallees','dolomiti','are','whistler',
    'vail','valle-nevado','cardrona','perisher','afriski']
  for (const id of stops) {
    const start = Date.now()
    await open(p,url(id,'&tab=guide'))
    await p.locator('.lod-feature').waitFor()
    const elapsed = Date.now()-start
    assert.equal(await p.locator('.lod-grip').getAttribute('aria-expanded'),'true')
    const guide = p.locator('.lod-feature')
    const button = guide.locator('button').first()
    const name = await button.locator('b').innerText()
    const key = await button.getAttribute('data-value')
    await shot(p,engine+'-'+id+'-guide')
    await button.click()
    const link = await share(p)
    assert.equal(link.searchParams.get('poi'),key)
    await open(p,link.href)
    await p.locator('.lod[data-mode=place]').waitFor()
    assert.equal((await p.locator('.lod-title').innerText()).trim(),name)
    const pinned = !!await p.locator('.lod-coords').count()
    if (pinned) await p.locator('.lod-pin.place:visible').first().waitFor({timeout:3500})
    await shot(p,engine+'-'+id+'-place')
    await click(p,'back')
    await field(p,'query').fill(name.normalize('NFKD').replace(/[\u0300-\u036f]/g,''))
    await action(p,'place',key,'.lod-results').waitFor()
    if (id==='niseko' || id==='perisher') await audit(p,engine+'-'+id+'-places')
    console.log('Guide',id,elapsed+'ms',pinned?'station':'name',key)
  }
  await p.close()
}

async function portals(browser,engine) {
  const p = await page(browser,{width:390,height:844},true)
  await open(p,url('chongli','&route=8C'))
  await click(p,'save-line',undefined,'.lod-selection')
  await p.goto(new URL('?view=favorites&resort=chongli',host.url).href,{waitUntil:'domcontentloaded'})
  const saved = p.locator('a[href*="view=mountain"][href*="route=8C"]')
  await saved.first().click()
  await ready(p)
  assert((await p.locator('.lod-selection').innerText()).includes('向日葵'))
  await click(p,'traffic')
  await p.locator('.a-world[data-mode=traffic] [data-stop]').first().waitFor()
  assert.equal(new URL(p.url()).searchParams.get('traffic'),'1')
  await p.locator('[data-map=detail]').first().click()
  const card = p.locator('.a-world[data-mode=detail] a[href*="view=mountain"]').first()
  assert.equal(new URL(await card.getAttribute('href'),host.url).searchParams.get('resort'),'chongli')
  await card.click()
  await ready(p)
  await click(p,'areas','focus','.lod-top')
  await card.waitFor()
  assert.equal(new URL(p.url()).searchParams.get('focus'),'1')
  assert.equal(new URL(await card.getAttribute('href'),host.url).searchParams.get('resort'),'chongli')
  await p.close()
  console.log('Favourites, transport, resort card and local map hand-offs passed',engine)
}

async function playThrough(browser,engine) {
  const p = await page(browser,{width:390,height:844},true)
  await open(p,url('chongli','&route=01-2&at=.70'))
  await click(p,'planner',undefined,'.lod-pick-start')
  await click(p,'plan-mode','custom')
  for (const match of ['山丹丹','6A']) {
    await p.locator('[data-lod=add]').filter({hasText:match}).first().click()
  }
  await field(p,'autopilot').check()
  await shot(p,engine+'-crossing-plan')
  const game = await launch(p,'go-plan','play')
  assert.equal(game.get('auto'),'1')
  assert.equal(Number(game.get('at')),.70)
  assert(game.get('plan').includes('WY~'))
  const began = Date.now()
  for (const [i,key] of ['长龙道','山丹丹','芍药花'].entries()) {
    await p.locator('#rd-leg').filter({hasText:(i+1)+' / 3'}).waitFor({timeout:45000})
    const leg = await p.locator('#rd-route').innerText()
    assert(leg.includes(key),engine+' unexpected leg '+leg)
    console.log('In-game transfer',engine,key,(Date.now()-began)+'ms')
  }
  await p.close()
}

async function performanceCheck(browser,engine) {
  const p = await page(browser,{width:390,height:844},true)
  await p.emulateMedia({reducedMotion:'no-preference'})
  const measurements = []
  for (const id of ['chongli','qianhai','dolomiti']) {
    const begin = Date.now()
    await open(p,url(id))
    const load = Date.now()-begin
    await p.waitForTimeout(600)
    const capture = async changing => {
      const during = p.evaluate(() => new Promise(resolve => {
        const dt = []
        const start = performance.now()
        let last = start
        const frame = t => {
          if (t>last) dt.push(t-last)
          last = t
          if (t-start < 2300) return requestAnimationFrame(frame)
          dt.sort((a,b) => a-b)
          resolve({fps:Math.round(1000*dt.length/(t-start)),p95:Math.round(dt[Math.floor(.95*dt.length)])})
        }
        requestAnimationFrame(frame)
      }))
      if (changing) for (let i=0;i<14;i++) {
        await p.keyboard.press(i>7?'ArrowLeft':'ArrowRight')
        await p.waitForTimeout(130)
      }
      return during
    }
    const still = await capture(false), orbit = await capture(true)
    const start = Date.now()
    await click(p,'planner')
    await p.locator('[data-lod=go-plan]').waitFor()
    const result = {engine,id,load,still,orbit,plan:Date.now()-start}
    console.log('Motion benchmark',JSON.stringify(result))
    measurements.push(result)
  }
  await writeFile(join(out,engine+'-timings.json'),JSON.stringify(measurements,null,2))
  await p.close()
}

async function run(engine) {
  const apple = engine==='webkit'
  const path = process.env.LODGE_WEBKIT
  const settings = apple ? (path && existsSync(path) ? {executablePath:path} : {}) : {channel:process.env.LODGE_CHROME || 'chrome'}
  const browser = await (apple ? webkit : chromium).launch({headless:true,...settings})
  try {
    const basic = !['LODGE_STOPS','LODGE_PLAY','LODGE_PERF','LODGE_PORTALS'].some(key => process.env[key]==='only')
    if (!apple && basic) {
      await resort(browser)
      await itinerary(browser)
    }
    if (basic) await mobile(browser,engine)
    if (process.env.LODGE_PORTALS) await portals(browser,engine)
    if (process.env.LODGE_STOPS) await tour(browser,engine)
    if (process.env.LODGE_PLAY) await playThrough(browser,engine)
    if (process.env.LODGE_PERF) await performanceCheck(browser,engine)
  } catch (error) {
    for (const page of browser.contexts().flatMap(c => c.pages()))
      await page.screenshot({path:join(out,engine+'-failure.png')}).catch(() => {})
    throw error
  } finally {
    await browser.close()
  }
}

try {
  console.log('Resort checks',out)
  for (const engine of (process.env.LODGE_ENGINES || 'chromium').split(',')) await run(engine)
  assert.deepEqual(errors,[])
} finally {
  if (errors.length) console.error(errors.slice(0,8))
  await host.close()
}
