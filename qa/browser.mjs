/** Public controls only, against the production site and the released portable HTML. */
import {strict as assert} from 'node:assert'
import {chromium,webkit,firefox} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {preview,workspace} from './service.mjs'

const base=workspace('web'),local=await preview()
const offline=pathToFileURL(resolve('release/云顶滑雪公园.html')).href
const reports=[],errors=[],thirdParty=[]
const desktop={width:1440,height:900}
const action=(page,key)=>page.locator('button[data-action="'+key+'"]:visible').first()
const click=(page,key)=>action(page,key).click()
const bodyValue=(page,attr)=>page.locator('body').getAttribute('data-'+attr)
const hasView=async(page,name)=>assert.equal(await bodyValue(page,'view'),name)
const ensure=async(p,s)=>p.locator(s).first().waitFor({state:'visible'})
const delay=(p,t=140)=>p.waitForTimeout(t)
const where=new URL(local.url).origin
const fileOK=/^(file|data|blob|about):/

console.log('QA files',base)
function watch(p,label,expectedFailure=false){
  p.setDefaultTimeout(6000)
  const record=m=>errors.push(label+': '+String(m).slice(0,270))
  p.on('pageerror',e=>record(e.message))
  p.on('request',req=>{
    if(!fileOK.test(req.url())&&new URL(req.url()).origin!==where)thirdParty.push(req.url().slice(0,86))
  })
  if(!expectedFailure){
    p.on('response',r=>{if(r.status()>=400)record(r.status()+' '+r.url())})
    p.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ABORT'))record(r.url()+' '+r.failure()?.errorText)})
    p.on('console',e=>{if(e.type()==='error'||/THREE.WebGLProgram|Shader Error/i.test(e.text()))record(e.text())})
  }
}
async function open(p,target){
  const start=Date.now()
  await p.goto(target,{waitUntil:'domcontentloaded',timeout:25000})
  await p.locator('body[data-ready="true"], .error').first().waitFor({state:'attached',timeout:30000})
  if(await p.locator('.error').count())throw Error('WebGL load error: '+errors.slice(-4).join(' / '))
  await ensure(p,'canvas#stage')
  return Date.now()-start
}
async function shot(p,label){
  const image=await p.screenshot({path:join(base,label+'.jpg'),type:'jpeg',quality:89})
  assert(image.length>11000,label+' unexpectedly empty')
  const info=await p.evaluate(()=>({
    w:innerWidth,h:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,
    canvas:document.querySelector('#stage').width,
    bad:[...document.querySelectorAll('button:enabled')].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.width>0&&r.height>0&&getComputedStyle(b).visibility==='visible'&&
        !(b.getAttribute('aria-label')||b.innerText.trim()||b.title)
    }).length,
  }))
  assert(info.canvas>=info.w*.97)
  assert(info.overflow<2,'width overflow on '+label)
  assert.equal(info.bad,0,label+' unlabeled controls')
}
async function speed(p){
  return p.evaluate(()=>new Promise(done=>{
    let start=performance.now(),count=0
    const frame=t=>{count++;if(t-start>=1800)done(Math.round(1000*count/(t-start)));else requestAnimationFrame(frame)}
    requestAnimationFrame(frame)
  }))
}
async function download(p,name){
  const finished=p.waitForEvent('download')
  await p.locator('a[download="'+name+'"]').click()
  const item=await finished
  assert.equal(item.suggestedFilename(),name)
  const actual=await readFile(await item.path())
  const expected=await readFile('dist/'+(name.endsWith('.json')?'resorts/yunding/'+name.split('-')[1]:name))
  assert(actual.equals(expected),'download mismatch: '+name)
}
async function audit(p,label){
  if(process.env.AXE==='0')return
  // Analyse only the local page, no browser profile, remote scripts or app hooks.
  const src=await readFile('node_modules/axe-core/axe.min.js','utf8')
  const failures=await p.evaluate(src+'; axe.run(document, {runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}).then(result=>result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.slice(0,6).map(n=>[n.target[0],n.failureSummary])})))')
  if(failures.length){
    await writeFile(join(base,'a11y-'+label+'.json'),JSON.stringify(failures,null,2))
    console.log('a11y',label,failures.map(v=>v.id+':'+v.nodes.map(pair=>pair[0]).join(',')))
    errors.push(label+' accessibility: '+failures.map(s=>s.id).join(', '))
  }
}
async function exercise(context){
  console.log('Desktop interactions')
  const p=await context.newPage()
  watch(p,'desktop')
  await p.setViewportSize(desktop)
  const load=await open(p,local.url+'?view=resort&resort=yunding')
  await delay(p,800)
  await shot(p,'01-home')
  await audit(p,'home')
  const audio=action(p,'sound')
  assert.equal(await audio.getAttribute('aria-label'),'开启环境音')
  await audio.click()
  await ensure(p,'[aria-label="关闭环境音"]')
  const fps=await speed(p)
  reports.push({test:'desktop',load,fps})
  assert.equal(await action(p,'play').getAttribute('aria-label'),'暂停动画')
  await click(p,'play')
  assert.equal(await action(p,'play').getAttribute('aria-label'),'播放动画')
  for(const n of ['2×','4×','0.5×','1×']){
    await click(p,'speed')
    assert.equal(await action(p,'speed').innerText(),n)
  }
  const angle=()=>p.locator('#needle').getAttribute('transform')
  const first=await angle()
  await p.mouse.move(847,479)
  await p.mouse.down()
  await p.mouse.move(411,552,{steps:18})
  await p.mouse.up()
  await delay(p,350)
  assert.notEqual(await angle(),first)
  await hasView(p,'home')
  await click(p,'north')
  await delay(p,920)
  await shot(p,'02-north')
  await p.mouse.move(810,456)
  const before=await p.locator('#scale').innerText()
  await p.mouse.wheel(0,-890)
  await delay(p,510)
  assert.notEqual(await p.locator('#scale').innerText(),before)
  await click(p,'in')
  await click(p,'out')
  await click(p,'reset')
  await click(p,'spin')
  await delay(p,190)
  assert.equal(await action(p,'spin').getAttribute('aria-pressed'),'true')
  await click(p,'spin')
  await click(p,'home')
  await delay(p,790)
  await p.locator('.pin[data-landmark="summit"]').click()
  await hasView(p,'focus')
  await p.keyboard.press('Home')
  await delay(p,890)
  await p.locator('.pin[data-landmark="HP"]').click()
  await hasView(p,'detail')
  assert.match(await p.locator('#peek h2').innerText(),/U 型场地/)
  await click(p,'back')
  const results=p.locator('#matches .result')
  assert.equal(await results.count(),45)
  await audit(p,'index')
  for(const [category,n] of Object.entries({easy:3,intermediate:17,advanced:13,park:7,lift:5,all:45})){
    await p.locator('[data-category="'+category+'"]').click()
    assert.equal(await results.count(),n,category)
  }
  let search=p.getByRole('searchbox')
  await search.fill('NoMatch42')
  assert.equal(await results.count(),0)
  await click(p,'clear')
  await search.fill('柳兰')
  assert.equal(await results.count(),1)
  await p.locator('[data-item="1G"]').click()
  assert.match(await p.locator('.detail-title').innerText(),/推定走向/)
  await click(p,'back')
  assert.equal(await search.inputValue(),'柳兰')
  await search.fill('6k')
  await p.locator('[data-item="6K"]').click()
  assert.match(await p.locator('.detail-title').innerText(),/仅连接段/)
  await click(p,'back')
  await search.fill('曼陀罗')
  await p.locator('[data-item="1A"]').click()
  await delay(p,550)
  await shot(p,'03-run')
  await audit(p,'run')
  await p.locator('#scrub').fill('391')
  assert.match(await p.locator('#scrub-readout').innerText(),/39%/)
  await click(p,'follow')
  await hasView(p,'follow')
  await click(p,'play')
  await p.locator('#journey-progress').fill('467')
  await delay(p,630)
  assert.equal(await p.locator('#journey-progress').inputValue(),'467')
  assert.match(await p.locator('#altitude').innerText(),/\d/)
  await shot(p,'04-chase')
  await audit(p,'chase')
  await click(p,'eye')
  await delay(p,530)
  assert.equal(await bodyValue(p,'eye'),'true')
  await shot(p,'05-eye')
  await click(p,'restart')
  await delay(p)
  assert(Number(await p.locator('#journey-progress').inputValue())<2)
  await click(p,'next')
  await click(p,'prev')
  await click(p,'chase')
  assert.equal(await bodyValue(p,'eye'),'false')
  await click(p,'ride')
  await click(p,'weather')
  await click(p,'snow')
  await p.locator('[data-time-choice=night]').click()
  assert.equal(await bodyValue(p,'time'),'night')
  await delay(p,1090)
  await shot(p,'06-night')
  await audit(p,'night')
  await click(p,'layers')
  for(const name of ['tags','color','exact']){
    const el=action(p,name),old=await el.getAttribute('aria-checked')
    await el.click()
    assert.notEqual(await el.getAttribute('aria-checked'),old)
  }
  await click(p,'cinema')
  assert.equal(await bodyValue(p,'cinema'),'true')
  await p.keyboard.press('h')
  assert.equal(await bodyValue(p,'cinema'),'false')
  await click(p,'tour')
  await p.locator('[data-shot="5"]').click()
  assert.match(await p.locator('.journey-title').innerText(),/连续跳台/)
  await click(p,'prev')
  assert.match(await p.locator('.journey-title').innerText(),/U 型池/)
  await click(p,'next')
  await p.keyboard.press('Escape')
  await hasView(p,'home')
  await click(p,'library')
  await p.locator('button[data-resort=yunding]').click()
  await click(p,'library')
  await audit(p,'library')
  await click(p,'loop')
  await hasView(p,'follow')
  assert.equal(await bodyValue(p,'circuit'),'true')
  await click(p,'play')
  await ensure(p,'#local-map canvas')
  await delay(p,250)
  await audit(p,'locator')
  const map=p.locator('#local-map canvas')
  const box=await map.boundingBox()
  const drag=p.locator('#journey-progress')
  await map.click({position:{x:.5*box.width,y:.5*box.height}})
  await delay(p,240)
  const pos=Number(await drag.inputValue())
  assert(pos>410&&pos<605,'Tap-to-seek out of range '+pos)
  await p.keyboard.press('m')
  assert(await map.isHidden())
  await click(p,'locator')
  assert(await map.isVisible())
  await click(p,'eye')
  await drag.fill('1000')
  await delay(p,270)
  assert.match(await p.locator('.journey-title').innerText(),/1 号索道/)
  await click(p,'play')
  await ensure(p,'[data-action=ski][aria-pressed=true]')
  assert.match(await p.locator('.journey-title').innerText(),/1A/)
  assert.equal(await bodyValue(p,'eye'),'true')
  await drag.fill('1000')
  await ensure(p,'[data-action=ride][aria-pressed=true]')
  assert.equal(await bodyValue(p,'circuit'),'true')
  assert.equal(await bodyValue(p,'eye'),'true')
  await click(p,'next')
  assert.match(await p.locator('.journey-title').innerText(),/1A/)
  await click(p,'prev')
  assert.match(await p.locator('.journey-title').innerText(),/1 号索道/)
  await click(p,'home')
  assert.equal(await bodyValue(p,'circuit'),'false')
  await click(p,'library')
  await click(p,'showcase')
  await hasView(p,'show')
  await ensure(p,'#story')
  await p.mouse.click(607,419)
  await hasView(p,'home')
  await click(p,'info')
  await ensure(p,'dialog[open] .guide')
  await p.locator('dialog [data-action=data]').click()
  await ensure(p,'dialog[open] .source-text')
  await audit(p,'sources')
  for(const name of ['yunding-survey.json','yunding-atlas.json','credits.txt'])await download(p,name)
  await click(p,'modal-close')
  await click(p,'weather')
  await p.locator('[data-time-choice=day]').click()
  await click(p,'index')
  // Every entry has a rendered model detail, focusable action, and a live actor.
  const ids=await results.evaluateAll(rows=>rows.map(b=>b.dataset.item))
  assert.equal(ids.length,45)
  for(const key of ids){
    await p.locator('button[data-item="'+key+'"]').click()
    await hasView(p,'detail')
    assert(!/NaN|undefined/.test(await p.locator('#peek').innerText()),key)
    await click(p,'follow')
    await ensure(p,'#journey-progress')
    await hasView(p,'follow')
    await click(p,'index')
  }
  await audio.click()
  await ensure(p,'[aria-label="开启环境音"]')
  await p.close()
  console.log('Checked 45 routes, transport, dialogs, level filters, night, scales and motion')
}

async function smoke(context,name){
  const p=await context.newPage()
  watch(p,name)
  const network=await open(p,local.url+'?resort=yunding&view=ride&route=L1&time=sunset&paused=1')
  await delay(p,520)
  await hasView(p,'follow')
  await shot(p,name+'-ride')
  await click(p,'eye')
  await ensure(p,'button.vehicle[data-current="吊箱"]')
  await click(p,'vehicle')
  await ensure(p,'button.vehicle[data-current="吊椅"]')
  assert.equal(await bodyValue(p,'eye'),'true')
  assert.equal(await action(p,'play').getAttribute('aria-label'),'播放动画')
  await click(p,'vehicle')
  await ensure(p,'button.vehicle[data-current="吊箱"]')
  await click(p,'chase')
  await click(p,'home')
  await click(p,'index')
  await p.locator('button[data-item=HP]').click()
  await click(p,'follow')
  await p.locator('#journey-progress').fill('256')
  await delay(p,520)
  await shot(p,name+'-halfpipe')
  await p.close()
  const f=await context.newPage()
  watch(f,name+'-file')
  await context.setOffline(true)
  try{
    const file=await open(f,offline+'?view=ski&route=1A&at=.15&camera=eye&paused=1')
    await ensure(f,'button[data-action=eye][aria-pressed=true]')
    await delay(f,400)
    await click(f,'locator')
    await ensure(f,'#local-map canvas')
    await delay(f,200)
    assert.match(await f.locator('.map-footer').innerText(),/距终点/)
    assert.match(await f.locator('.map-footer strong').innerText(),/km/)
    await shot(f,name+'-offline')
    await click(f,'data')
    await ensure(f,'dialog[open] .source-text')
    if(name==='chrome'){
      for(const key of ['yunding-survey.json','yunding-atlas.json','credits.txt'])await download(f,key)
    }
    await f.goto(offline+'?view=plan&route=L22')
    await ensure(f,'.sheet-row[data-trace="L22"][aria-pressed=true]')
    await f.locator('.ski-code[data-trace="5A"] rect').click()
    await ensure(f,'.sheet-row[data-trace="5A"][aria-pressed=true]')
    await f.locator('.flat-jumps a').click()
    await ensure(f,'body[data-ready=true][data-view=detail]')
    assert.match(await f.locator('.detail-title').innerText(),/雪绒花/)
    reports.push({test:name,network,file})
    console.log(name,'HTTP',network,'ms · file offline',file,'ms')
  }finally{
    await f.close()
    await context.setOffline(false)
  }
}

async function trailMap(context){
  const p=await context.newPage()
  watch(p,'flat map')
  await p.setViewportSize(desktop)
  await open(p,local.url+'?view=resort&resort=yunding')
  await click(p,'index')
  const meshes=[]
  p.on('request',req=>{if(req.url().includes('.glb'))meshes.push(req.url())})
  await p.locator('.sheet-access').click()
  await ensure(p,'body[data-view=plan][data-ready=true]')
  await ensure(p,'#flat-map')
  assert.equal(await p.locator('canvas').count(),0)
  assert.equal(await p.locator('.sheet-row').count(),45)
  assert.deepEqual(meshes,[])
  await p.locator('#flat-paper').evaluate(el=>el.decode())
  const keys=await p.locator('.ski-code').evaluateAll(nodes=>nodes.map(el=>el.dataset.trace))
  assert.equal(new Set(keys).size,45)
  for(const k of keys){
    await p.locator('.ski-code[data-trace="'+k+'"] rect').click()
    await ensure(p,'.sheet-row[data-trace="'+k+'"][aria-pressed=true]')
    assert.equal(await p.locator('.sheet-row[aria-pressed=true]').count(),1)
    assert.match(await p.locator('.sheet-active').innerText(),/落差/)
    assert((await p.locator('.flat-jumps a').getAttribute('href')).endsWith('&route='+k))
  }
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.sheet-row[aria-pressed=true]').count(),0)
  await audit(p,'trail-map')
  await p.locator('button[data-zoom="in"]').click()
  await ensure(p,'#flat-map.magnified')
  const prev=await p.locator('#flat-viewport').getAttribute('transform')
  await p.mouse.move(385,555)
  await p.mouse.down()
  await p.mouse.move(515,581,{steps:8})
  await p.mouse.up()
  assert.notEqual(await p.locator('#flat-viewport').getAttribute('transform'),prev)
  await p.locator('button[data-zoom=reset]').click()
  await ensure(p,'#flat-map:not(.magnified)')
  for(const [width,height] of [[320,568],[390,844],[667,375],[768,1024],[568,320],[858,720],[1080,738],[1440,900]]){
    await p.setViewportSize({width,height})
    await p.locator('.sheet-row[data-trace="1G"]').click()
    await ensure(p,'.ski-code.is-current[data-trace="1G"]')
    assert.match(await p.locator('.sheet-active').innerText(),/推定走向/)
    const metrics=await p.evaluate(()=>['#exhibit','.sheet','.directory','.sheet-head','.sheet-active','.sheet-columns'].map(k=>{
      const el=document.querySelector(k)
      return el.scrollWidth-el.clientWidth
    }))
    assert(metrics.every(x=>x<2),width+' overflow '+metrics)
    if(width===390)await audit(p,'trail-map-mobile')
    await p.screenshot({path:join(base,'flat-'+width+'.jpg')})
    await p.locator('#unselect').click()
  }
  await p.locator('.ski-code[data-trace="L1"] rect').click()
  await p.locator('.flat-jumps a').click()
  await ensure(p,'body[data-view=detail][data-ready=true]')
  assert.match(await p.locator('.detail-title').innerText(),/1 号索道/)
  console.log('All map markers, 8 sizes, pan, zoom, paper and 3D links passed')
  await p.close()
}

async function numberedMap(context){
  const p=await context.newPage()
  watch(p,'label map')
  await p.setViewportSize(desktop)
  await open(p,local.url+'?map=1&paused=1')
  await delay(p,1100)
  const nums=p.locator('#numbers button:visible')
  assert.equal(await nums.count(),45)
  const rects=await nums.evaluateAll(els=>els.map(el=>{
    const {left,top,right,bottom}=el.getBoundingClientRect()
    return {left,top,right,bottom,key:el.dataset.landmark}
  }))
  for(const [i,a] of rects.entries()){
    for(const b of rects.slice(i+1)){
      assert(a.left>=b.right||b.left>=a.right||a.top>=b.bottom||b.top>=a.bottom,a.key+' overlaps '+b.key)
    }
  }
  await shot(p,'numbered-map')
  await audit(p,'numbered-map')
  const tag=p.locator('#numbers button[data-landmark="1G"]')
  const a=await tag.boundingBox()
  await tag.hover()
  await delay(p,225)
  const b=await tag.boundingBox()
  assert(Math.abs(a.x+a.width/2-b.x-b.width/2)<1&&Math.abs(a.y+a.height/2-b.y-b.height/2)<1)
  await tag.click()
  await hasView(p,'detail')
  assert.match(await p.locator('.detail-title').innerText(),/推定走向/)
  await click(p,'home')
  await delay(p,900)
  await click(p,'layers')
  await click(p,'tags')
  await p.locator('#numbers').waitFor({state:'hidden'})
  assert.equal(await nums.count(),0)
  await click(p,'tags')
  await ensure(p,'#numbers')
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:390,height:844})
  await delay(p,1120)
  const count=await nums.count()
  assert(count>7&&count<20,'Small display crowding '+count)
  await ensure(p,'#numbers button[data-landmark="1A"]')
  await shot(p,'numbered-narrow')
  await open(p,local.url+'?cinema=1&map=1&labels=1&paused=1')
  await p.locator('#numbers button[data-landmark="1A"]').click()
  await hasView(p,'detail')
  assert.equal(await bodyValue(p,'cinema'),'false')
  await ensure(p,'.detail-title')
  console.log('Map labels, hit areas and visibility',rects.length,'desktop,',count,'portrait')
  await p.close()
}

async function pickSubject(context){
  // Known pixel positions from two stills in a fixed viewport. The two riders
  // share the same route, so checking only its name would miss a wrong pick.
  const p=await context.newPage()
  watch(p,'picking')
  await p.setViewportSize({width:1366,height:810})
  const positions=[]
  for(const [x,y] of [[755,332],[968,508]]){
    await open(p,local.url+'?route=HP&paused=1')
    await delay(p,1200)
    await p.mouse.move(x,y)
    await ensure(p,'#tip')
    assert.match(await p.locator('#tip').innerText(),/跟滑/)
    await p.mouse.click(x,y)
    await hasView(p,'follow')
    await click(p,'play')
    await delay(p,280)
    positions.push(Number(await p.locator('#journey-progress').inputValue()))
  }
  assert(positions[0]>210&&positions[0]<480&&positions[1]>580&&positions[1]<870)
  await open(p,local.url+'?route=L1&paused=1')
  await delay(p,1400)
  await p.locator('[data-end="0"]').click()
  await delay(p,1160)
  await p.mouse.move(779,213)
  await ensure(p,'#tip')
  assert.match(await p.locator('#tip').innerText(),/乘吊椅/)
  await p.mouse.click(779,213)
  await ensure(p,'button.vehicle[data-current="吊椅"]')
  await click(p,'eye')
  await ensure(p,'body[data-eye=true]')
  await click(p,'vehicle')
  await ensure(p,'button.vehicle[data-current="吊箱"]')
  await p.close()
  console.log('Selected two different HP riders and an ascending chair',positions)
}

async function tourLoop(context){
  const p=await context.newPage()
  watch(p,'loop')
  const now=Date.UTC(2026,11,16,6)
  await p.clock.install({time:new Date(now)})
  await p.clock.pauseAt(new Date(now+2000))
  await open(p,local.url+'?view=tour&speed=4&paused=0')
  await p.clock.fastForward(50)
  const sequence=[]
  for(let i=0;i<334;i++){
    await p.clock.fastForward(80)
    if(i%8===0||i===333){
      const current=await p.locator('.tour-line .now').getAttribute('data-shot')
      if(sequence.at(-1)!==current)sequence.push(current)
    }
  }
  assert.equal(sequence.join(''),'012345670')
  console.log('Tour loop',sequence.join(' → '))
  await open(p,local.url+'?view=show&speed=4&paused=0')
  await hasView(p,'show')
  const chapters=[],clock=new Set()
  for(let i=0;i<663;i++){
    await p.clock.fastForward(80)
    if(i%6===0){
      const id=await p.locator('#chapter').innerText()
      const n=Number(id.split('/')[0])
      if(chapters.at(-1)!==n)chapters.push(n)
      clock.add(await bodyValue(p,'time'))
      if(chapters.length===19)break
    }
  }
  assert.deepEqual(chapters,Array.from({length:19},(_,i)=>i%18+1))
  assert.deepEqual([...clock],['day','sunset','night'])
  await p.keyboard.press('Escape')
  await hasView(p,'home')
  assert.equal(await bodyValue(p,'cinema'),'false')
  console.log('Exhibit loop',chapters.join(' → '))
  await p.close()
}

async function sequenceAndLinks(context){
  const p=await context.newPage()
  watch(p,'sequence')
  // Isolate the clipboard in this disposable document. The real system
  // clipboard is never read or changed.
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}))
  const active=async name=>assert.match(await p.locator('.journey-title').innerText(),name)
  async function link(){
    await click(p,'moment')
    await ensure(p,'.manual-copy input')
    const href=await p.locator('.manual-copy input').inputValue()
    await click(p,'modal-close')
    return new URL(href)
  }
  await p.setViewportSize(desktop)
  await open(p,local.url+'?paused=1&speed=4')
  await click(p,'index')
  const play=action(p,'sequence')
  assert.match(await play.innerText(),/45/)
  await p.locator('#peek [data-category=easy]').click()
  assert.match(await play.innerText(),/3/)
  await click(p,'sequence')
  await active(/3A/)
  await ensure(p,'body[data-sequence=true] #local-map')
  await p.locator('#journey-progress').fill('1000')
  await p.locator('.journey-title',{hasText:'5A'}).waitFor()
  await click(p,'play')
  await click(p,'next')
  await active(/22E/)
  assert.equal(await action(p,'play').getAttribute('aria-label'),'播放动画')
  await click(p,'next')
  await active(/3A/)
  await click(p,'prev')
  await active(/22E/)
  const easy=await link()
  assert.equal(easy.searchParams.get('level'),'easy')
  assert(!easy.searchParams.has('list'))
  await click(p,'home')
  await click(p,'index')
  const search=p.locator('.lookup input')
  await search.fill('不存在的路线')
  assert.equal(await play.count(),0)
  await search.fill('6')
  const searched=await p.locator('#matches .result').evaluateAll(els=>els.map(el=>el.dataset.item))
  await click(p,'sequence')
  const searchLink=await link()
  assert.equal(searchLink.searchParams.get('list'),searched.join(','))
  await open(p,local.url+'?view=sequence&list=L1,HP,PGS&route=HP&at=.226&rider=2&camera=eye&speed=.5&snow=1&time=sunset&paused=1&foo=ignore#test')
  await active(/U 型场地/)
  await click(p,'locator')
  await p.mouse.move(851,411)
  await p.mouse.down()
  await p.mouse.move(730,373,{steps:4})
  await p.mouse.up()
  await p.mouse.wheel(0,-167)
  await delay(p,300)
  const copied=await link()
  const q=copied.searchParams
  assert.equal(copied.hash,'')
  assert(!q.has('foo'))
  for(const [k,v] of Object.entries({view:'sequence',list:'L1,HP,PGS',route:'HP',rider:'2',speed:'0.5',time:'sunset',camera:'eye',snow:'1',paused:'1',locator:'0'}))assert.equal(q.get(k),v,k)
  assert.equal(Number(q.get('at')),.226)
  assert(q.has('framing'))
  await open(p,copied.href)
  await ensure(p,'body[data-eye=true][data-sequence=true]')
  assert.equal(await p.locator('#journey-progress').inputValue(),'226')
  assert.equal((await link()).href,copied.href)
  await click(p,'prev')
  await ensure(p,'button.vehicle[data-current="吊箱"]')
  await click(p,'vehicle')
  await p.locator('#journey-progress').fill('317')
  await delay(p,200)
  const chair=await link()
  assert.equal(chair.searchParams.get('vehicle'),'chair')
  assert.equal(Number(chair.searchParams.get('at')),.317)
  await open(p,chair.href)
  await ensure(p,'button.vehicle[data-current="吊椅"]')
  assert.equal(await p.locator('#journey-progress').inputValue(),'317')
  await audit(p,'sequence')
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{document.body.dataset.testLink=v}}}))
  await click(p,'moment')
  assert.equal(await bodyValue(p,'test-link'),chair.href)
  await open(p,local.url+'?view=sequence&list=HP,AE,HP&route=AE&at=.9999&paused=0')
  await p.locator('.journey-title',{hasText:'U 型场地'}).waitFor()
  assert.match(await p.locator('.journey-head>span').innerText(),/1 \/ 2/)
  await open(p,local.url+'?view=sequence&list=INVALID,LT&route=INVALID&paused=1')
  await hasView(p,'home')
  console.log('Sequential playback, selection, first-person framing, round-trip links and clipboard fallback')
  await p.close()
}

async function circuitLoop(context){
  const p=await context.newPage()
  watch(p,'circuit')
  const now=Date.UTC(2026,11,16,6)
  await p.clock.install({time:new Date(now)})
  await p.clock.pauseAt(new Date(now+1000))
  await p.setViewportSize({width:840,height:580})
  await open(p,local.url+'?view=loop&speed=4&paused=0&camera=eye')
  const phases=[]
  for(let i=0;i<1864;i++){
    await p.clock.fastForward(80)
    if(i%25===0||i===1863){
      const state=await p.locator('.journey-head>span').innerText()
      if(phases.at(-1)!==state)phases.push(state)
    }
  }
  assert.deepEqual(phases,['环游上山','环游下滑','环游上山'])
  assert.equal(await action(p,'eye').getAttribute('aria-pressed'),'true')
  assert.equal(await action(p,'speed').innerText(),'4×')
  const t=Number(await p.locator('#journey-progress').inputValue())
  assert(t>8&&t<25,'Expected the cabin back near the lower terminal '+t)
  console.log('Uninterrupted 590 s lift–ski circuit',phases,t+'/1000')
  await p.close()
}

async function responsive(browser){
  const context=await browser.newContext({locale:'zh-CN',hasTouch:true,isMobile:true,
    reducedMotion:'reduce',deviceScaleFactor:1,viewport:{width:390,height:844}})
  try{
    const p=await context.newPage()
    watch(p,'touch')
    await open(p,local.url+'?view=resort&resort=yunding')
    assert.equal(await action(p,'play').getAttribute('aria-label'),'播放动画')
    const session=await context.newCDPSession(p)
    const pinch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
    const angle=await p.locator('#needle').getAttribute('transform')
    await pinch('touchStart',[{x:235,y:408,id:3}])
    for(let i=1;i<=12;i++)await pinch('touchMove',[{x:235-i*9,y:408+i,id:3}])
    await pinch('touchEnd',[])
    await delay(p)
    assert.notEqual(await p.locator('#needle').getAttribute('transform'),angle)
    const radius=await p.locator('#scale').textContent()
    const pair=d=>[{x:195-d,y:412,id:1},{x:195+d,y:412,id:2}]
    await pinch('touchStart',pair(24))
    for(let i=1;i<=12;i++)await pinch('touchMove',pair(24+i*10))
    await pinch('touchEnd',[])
    await delay(p,300)
    assert.notEqual(await p.locator('#scale').textContent(),radius)
    for(const [w,h] of [[320,568],[390,844],[667,375],[768,1024],[1024,768],[1440,900]]){
      await p.setViewportSize({width:w,height:h})
      await action(p,'home').tap()
      await delay(p)
      await shot(p,'home-'+w)
      const overlap=await p.evaluate(()=>{
        const blocked=[]
        for(const button of document.querySelectorAll('.open-index button,.side-tools button')){
          const r=button.getBoundingClientRect()
          if(!r.width||!r.height)continue
          for(const dx of [.16,.5,.84])for(const dy of [.35,.65]){
            const el=document.elementFromPoint(r.x+dx*r.width,r.y+dy*r.height)
            if(!el||!button.contains(el))blocked.push([button.dataset.action,el?.outerHTML.slice(0,90)])
          }
        }
        return blocked
      })
      assert.deepEqual(overlap,[],w+' × '+h+' controls blocked '+JSON.stringify(overlap))
      await action(p,'screening').tap()
      await ensure(p,'body[data-view=show][data-cinema=true]')
      await ensure(p,'#story')
      await ensure(p,'#hint')
      await p.touchscreen.tap(Math.round(w*.47),Math.round(h*.47))
      await ensure(p,'body[data-view=home]')
      await action(p,'index').tap()
      await delay(p)
      await shot(p,'index-'+w)
      await p.locator('[data-item="1A"]').tap()
      await delay(p)
      await shot(p,'detail-'+w)
      await action(p,'follow').tap()
      await delay(p)
      await shot(p,'chase-'+w)
      await action(p,'eye').tap()
      await action(p,'locator').tap()
      const map=await p.locator('#local-map canvas').boundingBox()
      const dock=await p.locator('.dock').boundingBox()
      assert(map.x>=0&&map.y>=0&&map.x+map.width<=w&&map.y+map.height<dock.y,'Map outside bounds '+w+'x'+h)
      assert(map.x>w*.5||map.x+map.width<w*.5||map.y+map.height<h*.5,'Map blocks centre '+w+'x'+h)
      await p.touchscreen.tap(Math.round(map.x+map.width*.65),Math.round(map.y+map.height*.5))
      await action(p,'locator').tap()
      await action(p,'cinema').tap()
      await p.touchscreen.tap(Math.round(w/2),Math.round(h/2))
      assert.equal(await bodyValue(p,'cinema'),'false')
    }
    await open(p,local.url+'?spin=1&paused=0')
    assert.equal(await action(p,'play').getAttribute('aria-label'),'暂停动画')
    console.log('6 layouts, reduced motion, explicit autoplay, single-finger orbit and pinch')
  }finally{await context.close()}
}
async function fallback(context){
  const p=await context.newPage()
  watch(p,'missing GLB',true)
  await p.addInitScript(()=>{
    // Force the cold path so this still tests a missing model after warm visits.
    localStorage.removeItem('iskiing.saved.starter')
  })
  await p.route('**/assets/mountain-*.bin',r=>r.fulfill({status:404,body:'missing'}))
  await p.route('**/model.glb',r=>r.fulfill({status:404,body:'missing'}))
  await p.goto(local.url+'?view=resort&resort=yunding')
  await ensure(p,'.error img')
  assert(await p.locator('.error img').evaluate(el=>el.complete&&el.naturalWidth>400))
  await p.unroute('**/model.glb')
  await p.unroute('**/assets/mountain-*.bin')
  await p.locator('.error').getByRole('link',{name:'重新加载',exact:true}).click()
  await ensure(p,'body[data-ready=true]')
  await p.close()
  const legacy=await context.newPage()
  watch(legacy,'WebGL unavailable',true)
  await legacy.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type==='webgl2')return null
      return context.call(this,type,...args)
    }
  })
  await legacy.goto(local.url+'?view=resort&resort=yunding')
  await legacy.getByText('查看平面雪道图').click()
  await ensure(legacy,'body[data-ready=true][data-view=plan]')
  assert.equal(await legacy.locator('.sheet-row').count(),45)
  await legacy.close()
  console.log('Broken asset fallback, reload and no WebGL map verified')
}

async function engine(name){
  const options={locale:'zh-CN',viewport:desktop}
  let context,browser
  if(name==='firefox'&&process.platform==='darwin'){
    const home=join(base,'fx'),profile=join(home,'Library/Application Support/Firefox/Profiles/default')
    await mkdir(profile,{recursive:true})
    await mkdir(join(home,'temporary'),{recursive:true})
    context=await firefox.launchPersistentContext(profile,{...options,headless:true,
      env:{...process.env,HOME:home,TMPDIR:home+'/temporary',CFFIXED_USER_HOME:home,MOZ_CRASHREPORTER_DISABLE:'1'}})
  }else{
    const kind={chrome:chromium,chromium,webkit,firefox}[name]
    assert(kind)
    browser=await kind.launch({headless:true,...(name==='chrome'?{channel:'chrome'}:{})})
    context=await browser.newContext(options)
  }
  try{
    console.log(name,context.browser()?.version())
    if(process.env.ONLY!=='full')await smoke(context,name)
    if(['chrome','chromium'].includes(name)&&process.env.ONLY!=='smoke'){
      if(!process.env.PART||process.env.PART==='desktop')await exercise(context)
      if(!process.env.PART||process.env.PART==='mobile')await responsive(browser)
      if(!process.env.PART||process.env.PART==='map')await numberedMap(context)
      if(!process.env.PART||process.env.PART==='sheet')await trailMap(context)
      if(!process.env.PART||process.env.PART==='picking')await pickSubject(context)
      // Playwright's clock belongs to its entire context. Keep manual time
      // away from wall-clock checks and from other simulated cameras.
      async function isolatedClock(test){
        const clockContext=await browser.newContext(options)
        try{await test(clockContext)}finally{await clockContext.close()}
      }
      if(!process.env.PART||process.env.PART==='tour')await isolatedClock(tourLoop)
      if(!process.env.PART||process.env.PART==='sequence')await sequenceAndLinks(context)
      if(!process.env.PART||process.env.PART==='circuit')await isolatedClock(circuitLoop)
      if(!process.env.PART||process.env.PART==='fallback')await fallback(context)
    }
  }finally{
    await context.close()
    await browser?.close()
  }
}

try{
  for(const name of (process.env.BROWSERS||'chrome').split(','))await engine(name)
  assert.deepEqual([...new Set(thirdParty)],[])
  assert.deepEqual([...new Set(errors)],[])
  console.log('No unexpected requests or browser errors.',reports)
}finally{
  if(errors.length)console.log('Issues',errors.slice(0,6))
  await writeFile(join(base,'report.json'),JSON.stringify({reports,errors,thirdParty},null,2))
  await local.close()
}
