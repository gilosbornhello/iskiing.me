/** Poster URL end to end. The live option uses only GET requests to our own site. */
import {strict as assert} from 'node:assert'
import {chromium,webkit,devices} from 'playwright'
import {preview,workspace} from './service.mjs'

const live=process.argv.includes('--live')
const site=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const out=workspace('carve')
const title='爱滑雪么 · iskiing.me'
console.log('Captures',out)
try{
  for(const [engine,model] of [[chromium,'Pixel 7'],[webkit,'iPhone 14']]){
    const name=engine.name()
    const profile=devices[model]
    const browser=await engine.launch(engine===chromium?{channel:process.env.BROWSER_CHANNEL||'chrome'}:{})
    try{
      const page=await browser.newPage({...profile,deviceScaleFactor:2,locale:'zh-CN',
        userAgent:profile.userAgent+' MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN'})
      page.setDefaultTimeout(live?35000:12000)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
      const ready=async view=>page.locator('body[data-ready=true][data-view='+view+']').waitFor({state:'attached'})
      const photo=tag=>page.screenshot({path:out+'/'+name+'-'+tag+'.png'})
      const entry=await page.goto(site.url+'carve/?from=timeline&isappinstalled=0',{waitUntil:'domcontentloaded'})
      assert.equal(entry.status(),200)
      const markup=await entry.text()
      assert.match(markup,/爱滑雪么 · 云顶单板刻滑 \| iskiing.me/)
      assert.match(markup,/云顶 8C 向日葵单板刻滑示范/)
      assert.match(markup,/滑动雪面就能接管/)
      assert.deepEqual(Object.keys(JSON.parse(markup.match(/data-files='([^']+)'/)[1])).sort(),['main','model','ride'])
      assert(!markup.includes('src="/carve/cover.jpg"'),'The share card must not compete with the mountain on a cold load')
      assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),'https://www.iskiing.me/carve/cover.jpg')
      await ready('play')
      await page.locator('#ride[data-phase=running]').waitFor({state:'attached'})
      const url=new URL(page.url())
      assert.equal(url.pathname,'/')
      for(const [k,v] of Object.entries({resort:'chongli',route:'8C',gear:'board',look:'ponytail',skill:'extreme',auto:'1'})){
        assert.equal(url.searchParams.get(k),v,k)
      }
      assert.match(await page.locator('#rd-route').innerText(),/8C\s*向日葵/)
      assert.match(await page.locator('.rd-stance').textContent(),/单板极限刻滑/)
      assert.match(await page.locator('[data-do=gear]').getAttribute('aria-label'),/单板/)
      await page.waitForFunction(()=>parseFloat(document.querySelector('#rd-length').textContent)>6)
      await photo('running')
      const cruise=page.locator('[data-do=cruise]')
      assert.equal(await cruise.getAttribute('aria-pressed'),'true')
      // Drag in the middle of the piste, including in the CSS-rotated portrait layout.
      const {width,height}=page.viewportSize()
      await page.mouse.move(width*.51,height*.5)
      await page.mouse.down()
      await page.mouse.move(width*.57,height*.59,{steps:8})
      await page.mouse.up()
      await page.locator('[data-do=cruise][aria-pressed=false]').waitFor({state:'attached'})
      await cruise.tap()
      await page.locator('[data-do=cruise][aria-pressed=true]').waitFor({state:'attached'})
      await page.goto(site.url,{waitUntil:'domcontentloaded'})
      await ready('earth')
      const check=async()=>{
        assert.equal(await page.title(),title)
        assert.equal(await page.locator('.e-logo').textContent(),'iskiing.me')
        assert.equal(await page.locator('.e-heading h1').textContent(),'爱滑雪么')
        assert.equal(await page.locator('.e-logo svg').count(),0)
        assert.equal(await page.locator('.e-logo .brand-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 115, 54)')
        const boxes=await page.locator('.e-header').evaluate(h=>[...h.children].map(e=>e.getBoundingClientRect())
          .filter(b=>b.width).map(b=>[b.left,b.right,innerWidth]))
        for(const [i,[x,right,width]] of boxes.entries()){
          assert(x>=0 && right<=width && (!i || x>=boxes[i-1][1]),JSON.stringify(boxes))
        }
      }
      await check()
      await photo('home')
      await page.setViewportSize({width:1091,height:720})
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
      await check()
      await photo('wide')
      assert.deepEqual(errors,[])
      console.log(name,'WeChat UA, card, auto carve, steering, resume and wordmark OK')
    }finally{await browser.close()}
  }
}finally{await site.close()}
