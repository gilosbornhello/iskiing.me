/** Invoked by deploy_test.py for its disposable loopback TLS listener. */
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {createHash,X509Certificate} from 'node:crypto'
import {readFile} from 'node:fs/promises'

const [port,pem]=process.argv.slice(2)
assert(/^\d+$/.test(port)&&Number(port)>=1024&&Number(port)<=65535)
const origin='https://127.0.0.1:'+port
const cert=new X509Certificate(await readFile(pem))
const spki=cert.publicKey.export({type:'spki',format:'der'})
const pin=createHash('sha256').update(spki).digest('base64')
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',
  args:['--ignore-certificate-errors-spki-list='+pin],headless:true})
try{
  const p=await browser.newPage({viewport:{width:1170,height:770},locale:'zh-CN',serviceWorkers:'block'})
  const errors=[],resources=new Map()
  p.setDefaultTimeout(12000)
  await p.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===origin||['data:','blob:'].includes(url.protocol))return route.continue()
    errors.push('Non-local request '+url.origin)
    return route.abort()
  })
  p.on('pageerror',err=>errors.push(err.message))
  p.on('requestfailed',r=>errors.push(r.url()))
  p.on('console',m=>{if(m.type()==='error'||/shader error/i.test(m.text()))errors.push(m.text().slice(0,220))})
  p.on('response',r=>{
    if(r.status()>=400)errors.push(r.status()+' '+r.url())
    resources.set(new URL(r.url()).pathname,r.headers())
  })
  await p.addInitScript(()=>{
    window.cspViolations=[]
    document.addEventListener('securitypolicyviolation',e=>window.cspViolations.push([e.violatedDirective,e.blockedURI]))
  })
  const first=await p.goto(origin+'/?view=ski&route=HP&camera=eye&paused=0')
  assert.equal(first.status(),200)
  assert.match(first.headers()['content-security-policy'],/script-src 'self' 'wasm-unsafe-eval'/)
  assert.match((await first.securityDetails()).protocol,/TLS 1\.[23]/)
  await p.locator('body[data-ready=true][data-eye=true]').waitFor()
  assert.equal(await p.evaluate(()=>isSecureContext),true)
  assert.match(await p.locator('.journey-title').innerText(),/U 型场地/)
  const t=await p.locator('#journey-progress').inputValue()
  await p.waitForFunction(v=>document.querySelector('#journey-progress').value!==v,t)
  await p.locator('body[data-quality=full]').waitFor()
  for(const key of ['mountain','detail']){
    const name=[...resources.keys()].find(k=>k.startsWith('/assets/'+key+'-'))
    assert(name)
    assert.equal(resources.get(name)['content-type'],'application/octet-stream')
    assert.equal(resources.get(name)['content-encoding'],'gzip')
    assert.match(resources.get(name)['cache-control'],/max-age=31536000/)
  }
  const sizes=await p.evaluate(()=>performance.getEntriesByType('resource')
    .filter(v=>/\/(mountain|detail)-.*\.bin$/.test(v.name)).map(v=>[v.encodedBodySize,v.decodedBodySize]))
  assert.equal(sizes.length,2)
  assert(sizes.every(([gz,plain])=>gz>0&&gz<plain*.8))
  console.log('Chrome base and detail bytes',sizes)
  assert.deepEqual(await p.evaluate(()=>window.cspViolations),[])
  await p.locator('button[data-action=index]:visible').first().click()
  await p.locator('.sheet-access').click()
  await p.locator('body[data-view=plan][data-ready=true]').waitFor()
  assert.equal(await p.locator('.sheet-row').count(),45)
  await p.locator('.sheet-row[data-trace="AE"]').click()
  await p.locator('#flat-paper').evaluate(img=>img.decode())
  assert.deepEqual(await p.evaluate(()=>window.cspViolations),[])
  await p.locator('.flat-jumps a').click()
  await p.locator('body[data-ready=true][data-view=detail]').waitFor()
  assert.match(await p.locator('.detail-title').innerText(),/空中技巧/)
  assert.deepEqual(await p.evaluate(()=>window.cspViolations),[])
  assert.deepEqual(errors,[])
  console.log('Local HTTPS Chrome, CSP, GLB, gzip, live HP and map → AE passed.')
  await p.close()
  if(process.env.TEST_NGINX_LINK==='1'){
    // Use a fresh context here. Request interception would disable Chromium's
    // HTTP cache, making the second (revalidated) visit unrepresentative.
    const q=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
      deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'})
    q.on('pageerror',e=>errors.push(e.message))
    q.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!/^(data:|blob:)/.test(r.url()))errors.push(r.url())})
    const cdp=await q.context().newCDPSession(q)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:false})
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,
      downloadThroughput:1250000,uploadThroughput:625000,connectionType:'cellular4g'})
    const stats=[]
    for(const cache of ['cold','warm']){
      const url=origin+'/?view=show&paused=0'
      await q.goto(url,{waitUntil:'domcontentloaded'})
      await q.locator('body[data-ready=true][data-view=show]').waitFor({timeout:25000})
      const result=await q.evaluate(()=>{
        const ms=Math.round(performance.now())
        const entries=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
          .filter(e=>e.name.startsWith(location.origin+'/'))
        return {ms,bytes:entries.reduce((total,e)=>total+e.transferSize,0),
          base:entries.find(e=>e.name.includes('/assets/mountain-'))?.transferSize??0,files:entries.length}
      })
      console.log('Emulated 10 Mbit/s 100 ms',cache,result)
      stats.push(result)
    }
    assert(stats[0].base>0&&stats[0].base<1700000&&stats[0].bytes<2100000)
    assert(stats[1].base<2048)
    assert(stats[1].bytes<stats[0].bytes/10)
    assert.deepEqual(errors,[])
    await q.close()
    for (const [name,query,budget] of [
      ['earth','?from=singlemessage&isappinstalled=0',230000],
      ['map','?view=map&resort=chongli',570000],
      ['play','?view=play&resort=chongli&gear=board&paused=1',575000],
      ['mountain','?view=mountain&resort=chongli',570000],
    ]){
      // Give each case its own profile so shared kits cannot hide a regression.
      const phone=await browser.newPage({viewport:{width:390,height:744},isMobile:true,hasTouch:true,
        deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'})
      const issues=[]
      phone.on('pageerror',e=>issues.push(e.message))
      phone.on('response',r=>{if(r.status()>=400)issues.push(r.url())})
      const session=await phone.context().newCDPSession(phone)
      await session.send('Network.enable')
      await session.send('Network.emulateNetworkConditions',{offline:false,latency:100,
        downloadThroughput:1250000,uploadThroughput:625000,connectionType:'cellular4g'})
      for(const cold of [true,false]){
        await phone.goto(origin+'/'+query,{waitUntil:'domcontentloaded'})
        const selector=name==='mountain'?'body[data-ready=true] .lod':'body[data-ready=true][data-view="'+name+'"]'
        await phone.locator(selector).waitFor({state:'attached',timeout:25000})
        const ms=await phone.evaluate(()=>Math.round(performance.now()))
        await phone.evaluate(()=>document.fonts.ready)
        await phone.waitForLoadState('load')
        const report=await phone.evaluate(()=>{
          const all=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
            .filter(e=>e.name.startsWith(location.origin+'/')&&!e.name.includes('-hd-'))
          return {bytes:all.reduce((total,e)=>total+e.transferSize,0),files:all.map(e=>new URL(e.name).pathname)}
        })
        console.log(name,cold?'cold':'warm',report.bytes,'bytes to first viewport',ms+' ms to ready')
        if(cold)assert(report.bytes>30000&&report.bytes<budget,name+' cold transfer exceeded budget')
        else assert(report.bytes<45000,name+' did not reuse data')
        if(name==='earth'){
          assert(!report.files.some(f=>/^\/(?:global|resorts|trials|films)\//.test(f)))
          assert(!report.files.some(f=>/\/(?:ride|lodge|main|geometry)-.*\.js/.test(f)))
        }
        if(name==='map')assert(!report.files.some(f=>/\.glb|\/sites\//.test(f)))
        assert.deepEqual(issues,[])
        await phone.goto('about:blank')
      }
      await phone.close()
    }
  }
}finally{await browser.close()}
