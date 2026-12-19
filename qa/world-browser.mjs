/** Exercise a built site with touch controls. Live mode only opens our public
 * pages and downloads the public CSV. No accounts or external maps involved. */
import { strict as assert } from 'node:assert'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium, webkit, devices } from 'playwright'
import { preview, workspace } from './service.mjs'
import { byCountry, modelIds, worldIds } from '../src/data/series.ts'
import { continent, fmt } from '../src/earth/geo.ts'

const live=process.argv.includes('--live')
const out=process.env.OUTPUT||workspace('world-browser')
mkdirSync(out,{recursive:true})
const {rows}=JSON.parse(readFileSync('public/lodge/world.json'))
const stops=new Map(rows.map(a=>[a.id,a]))
const csv=readFileSync('public/lodge/resorts.csv')
const layoutIssues=[]
const site=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
console.log('World browser checks',site.url,out)

async function exercise(browser,device,id){
  const label=browser.browserType().name(),profile=devices[device]
  const page=await browser.newPage({...profile,locale:'zh-CN',deviceScaleFactor:1,viewport:{width:390,height:844},
    userAgent:profile.userAgent+' MicroMessenger/8.0.60 NetType/WIFI',acceptDownloads:true})
  page.setDefaultTimeout(live?75000:30000)
  const errors=[],requests=[],loaded=new Set()
  const query=()=>new URL(page.url()).searchParams
  const find=s=>page.locator(s)
  const tap=s=>find(s).tap()
  const text=s=>find(s).innerText()
  const shot=name=>page.screenshot({path:out+'/'+label+'-'+name+'.png'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('requestfailed',r=>{
    // Navigating away cancels outstanding thumbnails and speculative loads.
    const reason=r.failure()?.errorText||''
    if(!/abort|cancel|interrupted/i.test(reason))errors.push(reason+' '+r.url())
  })
  page.on('console',m=>{if(m.type()==='error'||/shader error|content security policy/i.test(m.text()))errors.push(m.text().slice(0,260))})
  page.on('request',r=>{
    if(!r.url().startsWith(site.url))return
    const path=new URL(r.url()).pathname
    requests.push(path)
    loaded.add(path)
  })
  const check=()=>assert.deepEqual(errors,[],label+' '+page.url()+' '+errors.join(' | '))
  const ready=async view=>{
    await find('body[data-ready=true]'+(view==='mountain'?' .lod':'[data-view="'+view+'"]')).waitFor()
    assert.equal(query().get('lang'),'zh',page.url())
    assert.equal(await find('html').getAttribute('lang'),'zh-CN')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url()+' overflow')
    check()
  }
  const light=()=>assert.deepEqual(requests.filter(p=>/\.glb$|\/global\/(sites\/|catalog\.bin)|\/program\.json$|\/(?:mountain|detail)-[a-f0-9]+\.bin/.test(p)),[])
  const model=key=>{
    const layer='/global/sites/'+key+'.bin',program='/resorts/'+key+'/program.json'
    // Subsequent navigations can legitimately reuse Cache Storage.
    assert(loaded.has(layer),key+' missing terrain')
    assert.deepEqual(requests.filter(p=>p.startsWith('/global/sites/')&&p!==layer||
      p.endsWith('/program.json')&&p!==program||p.includes('/resorts/yunding/')||p==='/global/catalog.bin'),[])
  }
  const cards=()=>find('.w-stop').evaluateAll(list=>list.map(a=>a.dataset.area))
  const results=async (ids,limit=24)=>{
    const shown=ids.slice(0,limit)
    assert.deepEqual(await cards(),shown)
    assert.equal(await text('.w-status [role=status]'),ids.length?'找到 '+fmt(ids.length)+' 站，已显示 '+fmt(shown.length)+' 站':'没有匹配的雪场')
    assert.equal(await find('.c-next').isVisible(),ids.length>limit)
  }
  const country=find('.w-filter select').first(),kind=find('.w-filter select').last(),search=find('.w-filter input')
  const checkRegions=async()=>{
    // The row can scroll horizontally, but a continent label must stay on one line.
    const wrapped=await find('.w-regions button').evaluateAll(buttons=>buttons.filter(button=>{
      const range=document.createRange()
      range.selectNodeContents(button.firstChild)
      return range.getClientRects().length>1
    }).map(button=>button.textContent))
    if(wrapped.length)layoutIssues.push({label,width:page.viewportSize().width,wrapped})
  }
  const relay=async (zone,ids)=>{
    requests.length=0
    await tap('.w-hero .c-tour')
    await ready('show')
    await find('.relay-control').waitFor()
    assert.equal(query().get('relay'),zone)
    assert.equal(query().get('resort'),ids[0])
    model(ids[0])
    await shot(zone)
    requests.length=0
    if(zone==='world'){
      // Replay the last highlight to exercise the real timed station change.
      const end=new URL(page.url())
      end.searchParams.set('shot','16')
      end.searchParams.set('speed','4')
      await page.goto(end.href,{waitUntil:'domcontentloaded'})
      await ready('show')
      requests.length=0
    }else{
      await tap('[data-action=relay-play]')
      await find('[data-action=relay-play][aria-label="继续连播"]').waitFor()
      await tap('[data-action=relay-next]')
    }
    await page.waitForURL(u=>u.searchParams.get('resort')===ids[1])
    await ready('show')
    assert.equal(query().get('relay'),zone)
    assert((await text('#chapter')).includes(stops.get(ids[1]).name))
    if(zone!=='world')assert.equal(query().get('paused'),'1')
    model(ids[1])
    await tap('.relay-control a')
    await ready('world')
    assert.equal(await country.inputValue(),zone==='world'?'':zone.slice(6))
    await results(ids)
    console.log(label,zone,ids[0],'→',ids[1],'→ directory')
  }
  try{
    await page.goto(site.url+'?lang=zh',{waitUntil:'domcontentloaded'})
    await ready('earth')
    const facts=await find('.e-facts b').allTextContents()
    assert.deepEqual(facts.map(s=>Number(s.replaceAll(',',''))),[byCountry.size,worldIds.length,rows.reduce((n,a)=>n+a.runs,0)])
    assert(!loaded.has('/lodge/world.json'))
    await tap('.e-facts')
    await ready('world')
    assert(loaded.has('/lodge/world.json'))
    await results(worldIds)
    await page.waitForFunction(()=>document.querySelector('.w-photo img')?.naturalWidth>0)
    assert(loaded.has('/resorts/'+worldIds[0]+'/thumb.webp'))
    await shot('directory')
    await checkRegions()
    await page.setViewportSize({width:320,height:620})
    await ready('world')
    await checkRegions()
    await shot('directory-small')
    await page.setViewportSize({width:390,height:844})
    await tap('.c-next')
    await results(worldIds,48)
    await tap('[data-region=EU]')
    const europe=worldIds.filter(k=>continent(stops.get(k).code)==='欧洲')
    await results(europe)
    assert.equal(query().get('region'),'EU')
    assert.equal(await country.locator('option[value=CN]').count(),0)
    await country.selectOption('CH')
    await results(byCountry.get('CH'))
    await kind.selectOption('drop')
    await results(byCountry.get('CH').filter(k=>stops.get(k).drop>=500))
    await search.fill('no-match-xyz')
    await results([])
    assert(await find('.w-random').isDisabled())
    await tap('.w-status button')
    await results(worldIds)
    await search.fill('ニセコ')
    await find('[data-area=niseko]').waitFor()
    await tap('.w-status button')
    light()
    assert(!requests.some(p=>p.endsWith('/atlas.json')||p.endsWith('.csv')))
    await tap('.w-method summary')
    const [download]=await Promise.all([page.waitForEvent('download'),tap('.w-csv')])
    assert.equal(new URL(download.url()).pathname,'/lodge/resorts.csv')
    assert.equal(download.suggestedFilename(),'iskiing.me-resorts.csv')
    assert(readFileSync(await download.path()).equals(csv),'Downloaded CSV differs from the published list')
    check()
    console.log(label,'home, more, continent, country, experience, search and CSV OK')
    await relay('world',worldIds)
    await country.selectOption('CH')
    await relay('world-CH',byCountry.get('CH'))
    await tap('.w-status button')
    const stop=stops.get(id)
    assert(stop&&!modelIds.includes(id),id+' must be a newly added resort')
    await search.fill(stop.english)
    const card='.w-stop[data-area="'+id+'"]'
    await find(card).waitFor()
    await find(card).scrollIntoViewIfNeeded()
    await shot('card')
    const directory=page.url()
    const paths=[['雪道图','plan'],['连滑','play'],['刻滑','play'],['展播','show'],['环游','follow'],['沙盘','home'],['场内地图','mountain']]
    for(const [action,view] of paths){
      requests.length=0
      await tap(card+(action==='展播'?' .w-photo':' .w-actions a[aria-label$=" · '+action+'"]'))
      await ready(view)
      assert.equal(query().get('resort'),id)
      if(view==='plan'){
        light()
        assert(loaded.has('/resorts/'+id+'/atlas.json'))
        assert.equal(await find('.sheet-row').count(),stop.runs+stop.lifts)
        assert((await text('h1')).includes(stop.name))
      }else model(id)
      if(view==='play'){
        await find('#ride[data-phase=running] [data-do=cruise][aria-pressed=true]').waitFor()
        assert(!requests.some(p=>p.endsWith('/program.json')))
        if(action==='刻滑'){
          assert.match(await text('.rd-stance'),/单板极限刻滑/)
          assert.deepEqual([query().get('route'),Number(query().get('at'))],stop.launch)
        }else{
          assert.equal(query().get('plan'),stop.plan)
          assert.equal(await text('#rd-leg'),'1 / '+stop.plan.split(',').length+' 段')
        }
        const start=parseFloat(await text('#rd-length'))
        await page.waitForFunction(n=>parseFloat(document.querySelector('#rd-length').textContent)>n+2&&Number(document.querySelector('#rd-speed').textContent)>0,start)
      }
      if(view==='show'){
        assert(requests.includes('/resorts/'+id+'/program.json'))
        const chapter=await text('#chapter')
        assert.match(chapter,/\/ 18$/)
        await page.waitForFunction(s=>document.querySelector('#chapter').textContent!==s,chapter)
        await page.waitForFunction(()=>document.querySelector('#dissolve')?.hidden)
      }
      if(view==='follow'){
        await find('body[data-circuit=true] #journey-progress').waitFor()
        for(const heading of ['环游上山','环游下滑']){
          assert((await text('.journey-head')).includes(heading))
          const start=Number(await find('#journey-progress').inputValue())
          await page.waitForFunction(n=>document.querySelector('#journey-progress').valueAsNumber>n,start+(heading==='环游下滑'?5:0))
          if(heading==='环游上山')await tap('#follow [data-action=next]')
        }
      }
      if(view==='home')assert.equal(await text('#title'),stop.name)
      if(view==='mountain'){
        assert.equal(await text('.lod-identity h1 span'),stop.name)
        assert(!requests.some(p=>p.endsWith('/program.json')||p.includes('/spotlight-')))
        await shot(id+'-mountain')
        await tap('.lod-tabs [data-lod=tab][data-value=guide]')
        const guide=find('.lod-spotlight')
        await guide.waitFor()
        assert.equal(await guide.locator('h3').first().textContent(),stop.english)
        const [run,lift]=JSON.parse(readFileSync('public/resorts/'+id+'/program.json')).pair
        assert.deepEqual(await guide.locator('[data-lod=pick]').evaluateAll(lines=>lines.map(el=>el.dataset.value)),['L'+lift,run])
        const circuit=new URL(await guide.locator('.lod-circuit').getAttribute('href'),site.url)
        assert.equal(circuit.searchParams.get('resort'),id)
        assert.equal(circuit.searchParams.get('view'),'loop')
        await guide.scrollIntoViewIfNeeded()
      }
      await shot(id+'-'+(action==='刻滑'?'carve':view==='mountain'?'guide':view))
      check()
      console.log(label,id,action,'OK')
      if(view!=='mountain'){
        await page.goBack({waitUntil:'domcontentloaded'})
        await ready('world')
        assert.equal(page.url(),directory)
      }
    }
  }catch(e){
    console.error(label,page.url(),errors,await find('body').innerText({timeout:2000}).then(s=>s.slice(0,320)).catch(()=>''))
    await shot('failure').catch(()=>{})
    throw e
  }finally{
    writeFileSync(out+'/'+label+'.json',JSON.stringify({errors,layoutIssues:layoutIssues.filter(x=>x.label===label),loaded:[...loaded]},null,2))
    await page.close()
  }
}

try{
  for(const [engine,device,id] of [[chromium,'Pixel 7','perisher'],[webkit,'iPhone 14','yongpyong']]){
    const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
    try{await exercise(browser,device,id)}finally{await browser.close()}
  }
  assert.deepEqual(layoutIssues,[],'Wrapped continent names')
}finally{await site.close()}
