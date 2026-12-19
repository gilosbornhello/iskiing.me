/** Mobile links and in-product controls. Live mode visits only our public
 * website. No real chat, location, uploads or sign-in involved. */
import {chromium,webkit} from 'playwright'
import {preview,workspace} from './service.mjs'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {catalog} from './global-harness.mjs'
import {stories} from '../src/data/stories.ts'
import {carveLink} from '../src/data/featured.ts'
import {modelIds,villageIds,collections,galleryLink,placeLink,byCountry} from '../src/data/series.ts'
import {exhibits} from '../src/data/exhibits.generated.ts'

const live=process.argv.includes('--live')
const motion=JSON.parse(readFileSync('public/lodge/motion.json')).rows
const china=new Set(byCountry.get('CN'))
const paired=catalog.areas.filter(a=>a.code==='CN'&&motion[a.id]?.[1]&&(motion[a.id][5]||china.has(a.id))).length
const service=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview(process.env.EXHIBIT_ROOT)
const out=workspace('collection-test')
console.log(out)
const ids=process.env.ONLY?.split(',')||modelIds
const engines=process.env.WEBKIT?[webkit]:process.env.CHROME?[chromium]:[chromium,webkit]
try{
 for(const engine of engines){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
  const label=engine.name()
  try{
   const mobile=engine===webkit?'iPhone; CPU iPhone OS 17_5 like Mac OS X':'Linux; Android 14; wv'
   const p=await browser.newPage({viewport:{width:390,height:790},isMobile:true,hasTouch:true,deviceScaleFactor:1.25,locale:'zh-CN',userAgent:`Mozilla/5.0 (${mobile}) AppleWebKit/605.1.15 Mobile MicroMessenger/8.0.55 NetType/WIFI Language/zh_CN`})
   p.setDefaultTimeout(live?56000:13000)
   const errors=[]
   const loaded=new Set()
   let requests=[]
   p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
   p.on('pageerror',e=>errors.push(e.message))
   p.on('request',r=>{if(r.url().startsWith(service.url)){
     const path=new URL(r.url()).pathname
     requests.push(path)
     loaded.add(path)
   }})
   p.on('console',msg=>{if(msg.type()==='error'||/Shader Error|CSP:/i.test(msg.text()))errors.push(msg.text().slice(0,185))})
   await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>console.error('CSP:',e.violatedDirective,e.blockedURI)))
   const grab=name=>p.screenshot({path:out+'/'+label+'-'+name+'.png'})
   const visible=async selector=>p.locator(selector).first().waitFor()
   const tap=async selector=>p.locator(selector+':visible').first().tap()
   const read=async selector=>p.locator(selector).first().innerText()
   const action=name=>'[data-action="'+name+'"]'
   const visit=async (url,view)=>{
     requests=[]
     await p.goto(new URL(url,service.url).href,{waitUntil:'domcontentloaded'})
     try{await visible('body[data-ready=true][data-view='+view+']')}
     catch(e){console.error(label,p.url(),errors,await p.evaluate(()=>document.body.innerText.slice(0,160)));throw e}
     assert.deepEqual(errors,[],url+' '+JSON.stringify(errors.slice(-2)))
   }
   const noGlb=()=>assert(!requests.some(v=>/\.glb$|\/sites\/|\/mountain-[a-f0-9]+.bin/.test(v)),requests.join(', '))
   const fits=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,p.url()+' overflow')
   const links={}
   for(const [zone,expected] of Object.entries(collections)){
     const view=zone==='CN'?'china':'featured'
     await visit(galleryLink(expected[0])+'&from=singlemessage',view)
     await fits()
     const shelf=p.locator('.c-shelf article')
     const cards=await shelf.evaluateAll(items=>items.map(a=>[a.dataset.area,[...a.querySelectorAll('a')].map(node=>node.href)]))
     assert.deepEqual(cards.map(a=>a[0]),expected)
     assert.equal(await p.locator('.c-regions a').count(),5)
     assert.equal(await p.locator('.c-guide .c-print').getAttribute('href'),'/featured.pdf')
     assert(!requests.includes('/featured.pdf'),'the guide is optional')
     assert((await p.locator('.c-tour').getAttribute('href')).includes('relay='+zone))
     for(const [id,paths] of cards){
       assert.equal(paths.length,7,id)
       assert.equal(new URL(paths[6]).search,placeLink(id))
       assert(paths.every(url=>new URL(url).searchParams.get('resort')===id))
       assert.equal(new URL(paths[3]).searchParams.get('plan'),exhibits[id].plan)
       assert.equal(new URL(paths[4]).search,carveLink(id))
       assert(stories[id].paths.includes(new URL(paths[4]).searchParams.get('route')))
       assert.equal(new URL(paths[4]).searchParams.get('skill'),'extreme')
       links[id]=paths
     }
     await grab('gallery-'+zone)
     for(let start=0;start<expected.length;start+=6){
       await shelf.nth(start).scrollIntoViewIfNeeded()
       await p.waitForFunction(n=>[...document.querySelectorAll('.c-shelf img')].slice(n,n+6).every(a=>a.complete&&a.naturalWidth),start)
     }
     noGlb()
     for(const chip of await p.locator('[data-area-filter]').all()){
       const key=await chip.getAttribute('data-area-filter')
       await chip.tap()
       const n=await shelf.count()
       assert(n>0 && n===Number(await chip.locator('small').textContent()),zone+' '+key)
       if(key==='新增')assert.equal(n,38)
       if(key==='直升机')assert.equal(n,6)
     }
     await tap('[data-area-filter="全部"]')
     await p.locator('input[type=search]').fill(stories[expected.at(-1)].english)
     await visible('[data-area="'+expected.at(-1)+'"]')
     for(const [q,id] of ({JP:[['ニセコ','niseko'],['野沢温泉','nozawa'],['新雪谷','niseko'],['安比高原スキー場','w1087368359']],CN:[['吉克普林滑雪场','hemu'],['langshan','w1101207107']],EU:[['ski amade','amade']]}[zone]||[])){
       await p.locator('input[type=search]').fill(q)
       await visible('[data-area="'+id+'"]')
     }
     await p.locator('input[type=search]').fill('no-match-xyz')
     await tap('.c-empty button')
     assert.equal(await shelf.count(),expected.length)
     console.log(label,zone,expected.length,'links, covers, search, filters OK')
   }
   assert.equal(Object.keys(links).length,141)
   await visit('?view=show&resort=niseko&relay=JP&shot=16&paused=0&speed=4','show')
   await p.waitForURL(/resort=nozawa/)
   await visible('.relay-control')
   await tap(action('relay-play'))
   await visible('[data-action="relay-play"][aria-label="继续连播"]')
   await tap(action('relay-prev'))
   await p.waitForURL(/resort=niseko/)
   await visible('[data-action="relay-play"][aria-label="继续连播"]')
   await tap(action('relay-next'))
   await p.waitForURL(/resort=nozawa/)
   await visible('.relay-control')
   await tap('.relay-control a')
   await visible('body[data-view=featured] .c-tour')
   assert.equal(new URL(p.url()).searchParams.get('zone'),'JP')
   console.log(label,'automatic relay, pause and next / back OK')
   await visit('?view=running&country=CN','running')
   await fits()
   assert.match(await read('.c-result-title [role=status]'),/174/)
   const country=p.locator('.c-filters select').first(),ability=p.locator('.c-filters select').last()
   for(const [filter,expected] of [['aerial','103'],['paired',paired],['exhibit',china.size],['large','1']]){
     await ability.selectOption(filter)
     assert((await read('.c-result-title [role=status]')).includes('共 '+expected+' 个'),filter+' '+await read('.c-result-title [role=status]'))
   }
   assert.match(await read('.c-results h3'),/北大湖/)
   await country.selectOption('')
   assert.match(await read('.c-result-title [role=status]'),/203/)
   await tap('.c-result-title button')
   assert.match(await read('.c-result-title [role=status]'),/4,647/)
   await tap('.c-next')
   assert.equal(await p.locator('.c-results article').count(),72)
   await p.locator('input').fill('狼山')
   await visible('[data-area=w1101207107]')
   await p.locator('input').fill('吉克普林')
   await visible('[data-area=hemu]')
   noGlb()
   await grab('list')
   console.log(label,'141 covers, 5 regions, 4,647 rows and filters verified')
   for(const id of ids){
     const name=stories[id].name
     const [show,board,loop,auto]=links[id]||['show','resort','loop','play'].map(v=>'?view='+v+'&resort='+id+(v==='play'?'&auto=1&route=6A&plan='+encodeURIComponent(exhibits[id].plan):''))
     await visit(board,'home')
     assert.equal(await read('#title'),name)
     const layer=id.startsWith('nz-')?'/resorts/'+id+'/site.bin':'/global/sites/'+id+'.bin'
     // Relay visits can have already populated this page's Cache Storage.
     assert(loaded.has(layer),id+' missing '+layer)
     assert(!requests.some(v=>(v.includes('/global/sites/')||v.endsWith('/site.bin'))&&v!==layer),id+' loaded another station')
     assert(!requests.some(v=>/\/mountain-[a-f0-9]+\.bin/.test(v)||v.includes('/resorts/yunding/')),id+' unnecessary download')
     await fits()
     if(villageIds.includes(id)){
       const path='/lodge/'+(['genting','wanlong'].includes(id)?'chongli':id)+'.json'
       await p.waitForFunction(path=>performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname===path),path)
     }
     await p.waitForTimeout(430)
     await grab(id+'-home')
     const sectors=p.locator('.sector-menu select')
     if(await sectors.count()){
       const n=await sectors.locator('option').count()
       assert(n>=3,id+' missing sector')
       assert.equal(await sectors.inputValue(),'1')
       await sectors.selectOption(String(n-1))
       await visible('body[data-sector=true] .sector-menu')
       await tap('.dock [data-action=home]')
       assert.equal(await sectors.inputValue(),'0')
     }
     await tap(action('index'))
     await visible('#matches .result')
     assert.equal(await p.locator('#matches .result').count(),exhibits[id].runs+exhibits[id].lifts,id+' inventory')
     const plan=await p.locator('a.sheet-access').getAttribute('href')
     await visit(plan,'plan')
     await fits()
     assert.equal(await p.locator('.sheet-row').count(),exhibits[id].runs+exhibits[id].lifts)
     assert((await read('h1')).includes(name))
     assert(!/NaN|undefined|Infinity/.test(await read('.sheet-columns')),id+' measurements')
     assert(await p.locator('.sheet-row i').evaluateAll(items=>items.every(it=>Number(it.textContent.replace(/,/g,''))>0)))
     assert(loaded.has('/resorts/'+id+'/atlas.json'))
     noGlb()
     await grab(id+'-plan')
     await visit(show+'&shot=4','show')
     assert.equal(await read('#chapter'),'04 / 18')
     await tap(action('board'))
     await visible('#gear [data-action=board][aria-pressed=true]')
     await tap(action('skis'))
     await visible('#gear [data-action=skis][aria-pressed=true]')
     await grab(id+'-show')
     await visit(loop+'&speed=4','follow')
     await visible('body[data-circuit=true] .journey-head')
     async function advanceUntil(target){
       for(let tries=0;tries<(stories[id].cycle?.length||2);tries++){
         const heading=await read('.journey-head span')
         if(heading.includes(target))return
         await p.locator('#journey-progress').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input',{bubbles:true}))})
         await p.waitForFunction(s=>document.querySelector('.journey-head span')?.innerText!==s,heading)
       }
       throw Error(id+' did not reach '+target)
     }
     assert.match(await read('.journey-head'),/环游上山/)
     await advanceUntil('环游下滑')
     await visible('body[data-circuit=true] #gear')
     assert.match(await read('.journey-head'),/环游下滑/)
     await tap('#follow '+action('eye'))
     await visible('body[data-eye=true]')
     await grab(id+'-eye')
     await advanceUntil('环游上山')
     assert.match(await read('.journey-head'),/环游上山/)
     await grab(id+'-up')
     await tap(action('tour'))
     await visible('body[data-view=tour]')
     assert.equal(await p.locator('.tour-line button').count(),8)
     await visit(auto,'play')
     await visible('#ride[data-phase=running] [data-do=cruise][aria-pressed=true]')
     await grab(id+'-ride')
     await p.keyboard.press('b')
     await p.keyboard.press('p')
     await visible('#ride [data-do=cruise][aria-pressed=false]')
     if(links[id]){
       await visit(links[id][4],'play')
       await visible('#ride[data-phase=running] [data-do=cruise][aria-pressed=true]')
       assert.match(await p.locator('.rd-stance').textContent(),/单板极限刻滑/)
       await grab(id+'-carve')
     }
     assert.deepEqual(errors,[])
     console.log(label,id,name,'map, plan, gear, loop ↑↓↑, eye, tour, autoplay + takeover, carve OK')
   }
   await p.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl2'?null:get.call(this,k,...args)}})
   await visit('?view=show&resort=langshan&from=singlemessage','plan')
   assert.match(await read('h1'),/青格里狼山/)
   await visit('?view=resort&resort=jikepulin&from=timeline','plan')
   assert.match(await read('h1'),/吉克普林/)
   assert.deepEqual(errors,[])
   console.log(label,'aliases and fallback OK')
  }finally{await browser.close()}
 }
}finally{await service.close()}
