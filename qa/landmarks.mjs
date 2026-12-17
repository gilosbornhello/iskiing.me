/** Check public controls and URLs only. No external map, clipboard or chat access. */
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium,webkit} from 'playwright'
import {preview,workspace} from './service.mjs'
import {mappedStops,modelIds,villageFile,placeLink} from '../src/data/series.ts'
import {fieldLinks} from '../src/data/field-links.ts'
import {circuits,stories} from '../src/data/stories.ts'

const live=process.argv.includes('--live')
const host=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview(process.env.EXHIBIT_ROOT)
const out=workspace('landmarks')
const guides=!!process.env.GUIDES_ONLY
const ids=process.env.ONLY?.split(',')||(guides?modelIds:mappedStops)
const engines=process.env.WEBKIT?[webkit]:process.env.CHROME?[chromium]:[chromium,webkit]
const samples=['niseko','dolomiti','whistler','cardrona','nz-tukino','w339468206']
const key=ref=>'map-'+ref[0]+ref.split('/')[1]
console.log(out)

async function suite(engine){
  const label=engine.name(),apple=engine===webkit
  const b=await engine.launch(apple?{}:{channel:'chrome'})
  const device=apple?'iPhone; CPU iPhone OS 17_5 like Mac OS X':'Linux; Android 14; wv'
  const p=await b.newPage({viewport:apple?{width:375,height:745}:{width:360,height:740},isMobile:true,hasTouch:true,
    reducedMotion:'reduce',deviceScaleFactor:1.25,locale:'zh-CN',
    userAgent:`Mozilla/5.0 (${device}) AppleWebKit/605.1.15 Mobile MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN`})
  p.setDefaultTimeout(live?54000:16000)
  const errors=[]
  const paths=[]
  const one=selector=>p.locator(selector).first()
  const tap=selector=>one(selector+':visible').tap()
  const shot=tag=>p.screenshot({path:out+'/'+label+'-'+tag+'.png'})
  const fits=async()=>{
    const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.lod-inset,.lod-title,.lod-results,.lod-coords')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.tagName,e.className,e.scrollWidth,e.clientWidth]))
    assert.deepEqual(overflow,[],p.url()+' '+JSON.stringify(overflow))
  }
  const wall=async row=>{
    const [ref,name,,,lon,lat,route,,metres]=row
    await one('.lod[data-mode=place] .lod-coords').waitFor()
    assert.equal((await one('.lod-title').textContent()).trim(),name)
    const text=await one('.lod-coords').textContent()
    assert.ok(text.includes(lat.toFixed(5)) && text.includes(lon.toFixed(5)) && !text.includes('NaN'))
    assert.ok((await one('.lod-description').textContent()).includes((metres<10?10:metres)+' 米'))
    assert.equal(await p.locator('.lod-inset a[href="https://www.openstreetmap.org/'+ref+'"]').count(),1)
    assert.equal(await p.locator('.lod-inset [data-lod=pick][data-value="'+route+'"]').count(),1)
    await fits()
  }
  await p.addInitScript(()=>{
    for(const prop of ['share','clipboard'])Object.defineProperty(navigator,prop,{configurable:true,value:undefined})
    document.addEventListener('securitypolicyviolation',e=>console.error('CSP',e.violatedDirective,e.blockedURI))
  })
  p.on('request',r=>{
    const url=new URL(r.url())
    if(!/^https?:$/.test(url.protocol))return
    if(url.origin!==new URL(host.url).origin)errors.push('external request '+url.hostname)
    paths.push(url.pathname)
  })
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180))})
  const open=async url=>{
    paths.length=0
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await one('body[data-ready=true] .lod').waitFor()
  }
  // A shared point can arrive after the visitor started typing or selected
  // a slope. Check the main map remains usable even if the layer is corrupt.
  const slowLayer=async()=>{
    const file=villageFile('niseko')
    const {places}=JSON.parse(readFileSync(new URL('../public'+file,import.meta.url)))
    const pin=places.find(r=>r[1]==='HANA1')
    const value=key(pin[0])
    const link=new URL(placeLink('niseko')+'&poi='+value,host.url)
    const pattern=u=>u.pathname===file
    for(const mode of ['search','slope','corrupt']){
      let release
      const pending=new Promise(resolve=>{release=resolve})
      await p.route(pattern,async route=>{
        await pending
        if(mode==='corrupt')await route.fulfill({status:200,contentType:'application/json',body:'{'})
        else await route.continue()
      })
      try{
        await open(link.href)
        const query=one('[data-field=query]')
        if(mode==='search')await query.fill(pin[1])
        if(mode==='slope'){
          await tap('.lod-tabs [data-value=runs]')
          await tap('.lod-results [data-lod=pick]')
          await one('.lod[data-tab=runs][data-brief=true]').waitFor()
        }
        release()
        if(mode==='search'){
          await one('.lod-results .lod-place[data-value="'+value+'"]').waitFor()
          assert.equal(await query.inputValue(),pin[1])
          assert.ok(await query.evaluate(el=>document.activeElement===el))
        }else if(mode==='slope'){
          await p.waitForFunction(n=>Number(document.querySelector('.lod-tabs [data-value=places] small')?.textContent)>=n,places.length)
          assert.equal(await p.locator('.lod[data-tab=runs][data-brief=true]').count(),1)
        }else{
          await p.getByText('部分地点未载入，仍可查看雪道和上山线',{exact:true}).first().waitFor()
          await tap('.lod-tabs [data-value=lifts]')
          await one('.lod-results [data-lod=pick]').waitFor()
        }
        assert.deepEqual(errors,[],mode+' '+JSON.stringify(errors))
      }finally{release();await p.unroute(pattern)}
    }
    console.log(label,'late map search, selected run and broken layer OK')
  }
  const visitGuide=async id=>{
    await open(new URL('?view=mountain&resort='+id+'&tab=guide&from=singlemessage',host.url).href)
    const guide=one('.lod-spotlight')
    await guide.waitFor()
    if(mappedStops.includes(id))await guide.locator('[data-lod=place]').first().waitFor()
    assert.equal((await guide.locator('h3').first().textContent()).trim(),stories[id].english)
    const [run,lift]=circuits[id]
    assert.deepEqual(await guide.locator('[data-lod=pick]').evaluateAll(ns=>ns.map(n=>n.dataset.value)),['L'+lift,run],id)
    const link=new URL(await guide.locator('.lod-circuit').getAttribute('href'),host.url)
    assert.equal(link.searchParams.get('view'),'loop')
    assert.equal(link.searchParams.get('resort'),id)
    assert.equal(link.searchParams.get('paused'),'0')
    if(fieldLinks[id]){
      const a=guide.locator('a[target=_blank]')
      assert.equal(await a.getAttribute('href'),fieldLinks[id][1])
      assert.equal((await a.textContent()).trim(),fieldLinks[id][0])
    }
    await fits()
    if(samples.includes(id)||ids.length<6||['chongli','nz-harris'].includes(id)){
      assert.equal(await one('.lod-grip').getAttribute('aria-expanded'),'true')
      await shot(id+'-guide')
      if(mappedStops.includes(id)){
        await tap('.lod-spotlight [data-lod=place]')
        await one('.lod[data-mode=place] .lod-coords').waitFor()
        await tap('.lod-inset [data-lod=back]')
        await guide.waitFor()
      }
    }
    await tap('.lod-spotlight [data-lod=pick][data-value="'+run+'"]')
    await one('.lod[data-tab=runs][data-brief=true]').waitFor()
    assert.deepEqual(errors,[],id+' '+JSON.stringify(errors))
    console.log(label,id,'guide, two route links and automatic circuit OK')
  }
  let total=0
  try{
    if(!live&&!guides&&ids.includes('niseko'))await slowLayer()
    for(const id of ids){
      if(guides){await visitGuide(id);continue}
      assert.ok(mappedStops.includes(id),id)
      const file=villageFile(id)
      const {places}=JSON.parse(readFileSync(new URL('../public'+file,import.meta.url)))
      const direct=new URL(placeLink(id)+'&from=singlemessage',host.url)
      await open(direct.href)
      const selector='.lod-results .lod-place[data-value^="map-"]'
      await one(selector).waitFor()
      const active=p.locator(selector)
      assert.deepEqual(await active.evaluateAll(ns=>ns.map(n=>n.dataset.value)),places.map(r=>key(r[0])),id)
      assert.equal(paths.filter(v=>v===file).length,1,id+' duplicate or absent map')
      assert.ok(!paths.some(v=>v.includes('/spotlight-')),id+' guide should be lazy')
      assert.ok(!paths.some(v=>mappedStops.some(other=>other!==id&&v===villageFile(other))))
      await fits()
      const sample=samples.includes(id)||ids.length<5
      if(sample)await shot(id+'-points')
      const rows=process.env.ALL_PINS?places:[places.find(r=>r[2])||places[0]]
      for(const row of rows){
        const [ref,title,alias]=row
        const value=key(ref)
        const target='.lod-results .lod-place[data-value="'+value+'"]'
        if(row===rows[0]){
          const query=one('[data-field=query]')
          await query.fill((alias||title).slice(0,75))
          await query.blur()
          await one(target).waitFor()
        }
        await tap(target)
        await wall(row)
        if(sample&&row===rows[0]){
          await one('.lod-pin.place:visible').waitFor()
          await shot(id+'-selected')
          await tap('.lod-inset [data-lod=share]')
          const link=new URL(await one('.lod-modal textarea').inputValue())
          assert.equal(link.origin,direct.origin)
          assert.equal(link.searchParams.get('resort'),id)
          assert.equal(link.searchParams.get('poi'),value)
          assert.equal(link.searchParams.get('tab'),'places')
          await tap('.lod-modal [data-lod=close]')
          await open(link.href+'&from=timeline')
          await wall(row)
          await tap('.lod-inset [data-lod=navigate]')
          const g=new URL(await one('.lod-modal a[href*="google.com/maps"]').getAttribute('href'))
          assert.equal(g.searchParams.get('query'),row[5]+','+row[4])
          await tap('.lod-modal [data-lod=close]')
        }
        await tap('.lod-inset [data-lod=back]')
        if(row===rows[0])await one('[data-field=query]').fill('')
        total++
      }
      if(id==='niseko'){
        await tap('[data-lod=kind][data-value=cafe]')
        assert.equal(await active.count(),places.filter(r=>r[3]==='咖啡馆').length)
        await tap('[data-lod=kind][data-value=all]')
      }
      await tap(selector)
      await tap('.lod-inset [data-lod=pick]')
      await one('.lod[data-tab=lifts]').waitFor()
      assert.deepEqual(errors,[],id+' '+JSON.stringify(errors))
      console.log(label,id,places.length,'labels,',rows.length,'details, station OK')
    }
    console.log(label,ids.length,guides?'guides opened':'maps, '+total+' pins opened')
  }catch(error){
    console.error(p.url(),errors,await p.evaluate(()=>document.body.innerText.slice(0,250)).catch(()=>null))
    await shot('failure').catch(()=>{})
    throw error
  }finally{await b.close()}
}

try{for(const engine of engines)await suite(engine)}finally{await host.close()}
