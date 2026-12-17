/** Mobile links and in-product controls. Live mode visits only our public
 * website. No real chat, location, uploads or sign-in involved. */
import {chromium,webkit} from 'playwright'
import {preview,workspace} from './service.mjs'
import {strict as assert} from 'node:assert'
import {china} from '../src/data/china.ts'
import {modelIds,villageIds} from '../src/data/series.ts'
import {exhibits} from '../src/data/exhibits.generated.ts'

const live=process.argv.includes('--live')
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
   let requests=[]
   p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
   p.on('pageerror',e=>errors.push(e.message))
   p.on('request',r=>{if(r.url().startsWith(service.url))requests.push(new URL(r.url()).pathname)})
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
   await visit('?view=china&from=singlemessage','china')
   await fits()
   assert.equal(await p.locator('.c-shelf article').count(),13)
   const links=await p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.c-shelf article')].map(a=>[a.dataset.area,[...a.querySelectorAll('a')].map(node=>node.href)])))
   await p.locator('.c-more').scrollIntoViewIfNeeded()
   await p.waitForFunction(()=>[...document.images].every(a=>a.complete&&a.naturalWidth))
   noGlb()
   for(const [region,n] of [['新疆',4],['崇礼',5],['吉林',3],['黑龙江',1],['全部',13]]){
     await tap('[data-area-filter="'+region+'"]')
     assert.equal(await p.locator('.c-shelf article').count(),n)
   }
   await p.evaluate(()=>scrollTo(0,0))
   await grab('gallery')
   await visit('?view=running&country=CN','running')
   await fits()
   assert.match(await read('.c-result-title [role=status]'),/174/)
   const country=p.locator('select').first(),ability=p.locator('select').last()
   for(const [filter,expected] of [['aerial','103'],['paired','62'],['exhibit','13'],['large','1']]){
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
   console.log(label,'13 covers, 5 regions, 4,647 rows and filters verified')
   for(const id of ids){
     const name=china[id].name
     const [show,board,loop,auto]=links[id]||['show','resort','loop','play'].map(v=>'?view='+v+'&resort='+id+(v==='play'?'&auto=1&route=6A&plan='+encodeURIComponent(exhibits[id].plan):''))
     await visit(board,'home')
     assert.equal(await read('#title'),name)
     assert(requests.includes('/global/sites/'+id+'.bin'))
     assert(!requests.some(v=>/\/mountain-[a-f0-9]+\.bin/.test(v)||v.includes('/resorts/yunding/')),id+' unnecessary download')
     await fits()
     if(villageIds.includes(id)){
       const path='/lodge/'+(['genting','wanlong'].includes(id)?'chongli':id)+'.json'
       await p.waitForFunction(path=>performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname===path),path)
     }
     await p.waitForTimeout(430)
     await grab(id+'-home')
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
     assert(requests.includes('/resorts/'+id+'/atlas.json'))
     noGlb()
     await grab(id+'-plan')
     await visit(show+'&shot=4','show')
     assert.equal(await read('#chapter'),'04 / 18')
     await tap(action('board'))
     await visible('#gear [data-action=board][aria-pressed=true]')
     await tap(action('skis'))
     await visible('#gear [data-action=skis][aria-pressed=true]')
     await grab(id+'-show')
     await visit(loop+'&speed=4&at=0.999','follow')
     await visible('body[data-circuit=true] #gear')
     assert.match(await read('.journey-head'),/环游下滑/)
     await tap('#follow '+action('eye'))
     await visible('body[data-eye=true]')
     await grab(id+'-eye')
     await p.locator('#journey-progress').evaluate(el=>{el.value='999';el.dispatchEvent(new Event('input',{bubbles:true}))})
     await p.waitForFunction(()=>document.querySelector('.journey-head')?.innerText.includes('环游上山'))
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
     assert.deepEqual(errors,[])
     console.log(label,id,name,'map, plan, gear, loop ↑↓↑, eye, tour, autoplay + takeover OK')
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
