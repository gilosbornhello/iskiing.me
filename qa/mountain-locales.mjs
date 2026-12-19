/** Local-only browser checks for resort pages. SITE may point to a running
 * Vite server. Use LANGS=es,ar VIEWS=mountain,plan,resort BROWSERS=webkit
 * for a subset and SHOTS=1 to retain all screenshots. Set VIEWS=stops
 * to exercise the lazy resort guides and their place detail screens. */
import assert from 'node:assert/strict'
import {mkdirSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium,webkit} from 'playwright'
import {preview,workspace} from './service.mjs'

const out=process.env.OUTPUT||workspace('mountain-locales')
mkdirSync(out,{recursive:true})
const site=await preview()
const languages=(process.env.LANGS||'zh,en,ja,es,ar').split(',')
const engines=(process.env.BROWSERS||'chromium').split(',')
const screens=(process.env.VIEWS||'mountain,resort,plan').split(',')
const names={zh:'向日葵',en:'Sunflower',ja:'ヒマワリ',es:'Girasol',ar:'دوّار الشمس'}
const sizes=[[320,568],[390,844],[568,320],[768,1024],[1024,768],[1440,900]]
const checks=[],failures=[]
let id=''
const fail=message=>{failures.push([id,message]);console.error(id,message)}

function inspect(lang) {
  const issues=new Set()
  const root=document.querySelector('dialog[open]')||document.querySelector('#exhibit')
  const label=el=>el.id||el.dataset.lod||el.dataset.action||el.className||el.tagName
  const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility==='visible'
  const residue=lang==='ja'?/联滑规划|按名称搜索|选择起点|查看雪道|开启音乐|调[整节]行进|切换语言|输入编号|向日葵|搜[索尋]雪道或编号/:/[\u3400-\u9fff]/
  const check=text=>{
    if(text&&(lang!=='zh'&&residue.test(text)||/\{[a-z]+\}/i.test(text)))issues.add('untranslated '+text.trim().slice(0,135))
  }
  if(!document.documentElement.lang.startsWith(lang)||document.dir!==(lang==='ar'?'rtl':'ltr'))issues.add('locale')
  if(document.body.scrollWidth>innerWidth+1||root.scrollWidth>root.clientWidth+1)issues.add('page overflow')
  check(document.title)
  check(root.getAttribute('aria-label'))
  for(const el of root.querySelectorAll('*')){
    if(el.closest('style,script,noscript,[translate=no],[hidden],[data-no-i18n],dialog:not([open])'))continue
    for(const attr of ['title','aria-label','aria-description','aria-valuetext','placeholder','alt'])check(el.getAttribute(attr))
    for(const node of el.childNodes)if(node.nodeType===3)check(node.nodeValue)
  }
  for(const el of root.querySelectorAll('button,a,.locale-switch,.lod-scroll,.lod-panel-body,.lod-launch,.lod-brief-action,.lod-dialog-content,.lod-top,.lod-selection,.lod-tabs,.panel-head,.sheet-head,.sheet-active,.detail-numbers,.camera-modes,.journey-path,#gear,#follow,#popup,.open-index,.dock,.legend,.mast')){
    if(!visible(el)||el.closest('.lod-filter'))continue
    const box=el.getBoundingClientRect()
    if(box.left< -1||box.right>innerWidth+1)issues.add('clipped '+label(el))
    // Rotating compass needles and the italic logo intentionally overhang their boxes.
    if(!el.matches('.lod-north,.wordmark,.sheet-brand,#follow')&&el.clientWidth&&el.scrollWidth>el.clientWidth+2)issues.add('overflow '+label(el)+' '+(el.scrollWidth-el.clientWidth)+'px')
    if(el.matches('button')&&!el.textContent.trim()&&!el.getAttribute('aria-label'))issues.add('unnamed '+label(el))
  }
  const map=root.querySelector('#local-map canvas')
  if(map&&visible(map)){
    const rect=map.getBoundingClientRect()
    if(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)!==map)issues.add('covered locator map')
  }
  for(const el of root.querySelectorAll('input[type=range],.profile-ends,.ends,.map-paper,#flat-map,.lod-diagram,.lod-profile,.lod-north,.lod-scale,.tour-line,.bearing')){
    if(visible(el)&&getComputedStyle(el).direction!=='ltr')issues.add('reversed '+label(el))
  }
  if(!root.matches('dialog')){
    const boxes=[...root.querySelectorAll('.lod-top,.lod-panel,.lod-mast,.lod-selection,.lod-foot,.lod-stack,.dock,.caption,.legend,.side-tools,.open-index,#peek,#follow,#local-map,.relay-control,#story #gear')].filter(visible)
    for(let i=0;i<boxes.length;i++)for(let j=0;j<i;j++){
      if(boxes[j].contains(boxes[i])||boxes[i].contains(boxes[j]))continue
      const a=boxes[i].getBoundingClientRect(),b=boxes[j].getBoundingClientRect()
      const w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
      if(w>3&&h>3)issues.add('overlap '+label(boxes[i])+' '+label(boxes[j])+' '+Math.ceil(w)+'×'+Math.ceil(h))
    }
  }
  return [...issues]
}

async function run(page,lang,view,engine) {
  const prefix=[engine,lang,view].join('-')
  id=prefix
  const open=async (screen,resort,params={})=>{
    const query=new URLSearchParams({view:screen,resort,lang,...params})
    await page.goto(site.url+'?'+query,{waitUntil:'domcontentloaded'})
    await page.locator('body[data-ready=true]').waitFor({timeout:45000})
  }
  const click=selector=>page.locator(selector+':visible').first().click()
  const action=key=>click('[data-action="'+key+'"]')
  const lod=(key,value,scope='.lod')=>click(scope+' [data-lod="'+key+'"]'+(value?'[data-value="'+value+'"]':''))
  const check=async (stage,viewports=[[320,568]])=>{
    for(const [width,height] of viewports){
      id=prefix+'-'+stage+'-'+width+'x'+height
      await page.setViewportSize({width,height})
      await page.waitForFunction(([w,h])=>matchMedia('(width: '+w+'px) and (height: '+h+'px)').matches,[width,height])
      // Mobile WebKit and Chromium finish the visual viewport resize after
      // media queries change, particularly when returning from landscape.
      await page.waitForTimeout(140)
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      const problems=await page.evaluate(inspect,lang)
      for(const problem of problems)fail(problem)
      checks.push(id)
      if(problems.length||process.env.SHOTS)await page.screenshot({path:join(out,id+'.jpg'),quality:86})
    }
  }
  const locale=async()=>assert.equal(await page.locator('.locale-switch select:visible').inputValue(),lang)
  const search=async (selector,target)=>{
    const field=page.locator(selector)
    for(const term of ['向日葵',names[lang].replaceAll('\u0651','')]){
      await field.fill(term)
      assert((await page.locator(target).innerText()).includes(names[lang]))
    }
    await field.blur()
    await click(target)
  }
  if(view==='mountain'){
    await open('mountain','chongli')
    await check('runs',sizes)
    await lod('about',null,'.lod-mast')
    await locale()
    await check('about')
    await lod('close')
    await lod('weather')
    await check('weather')
    await lod('close')
    await lod('gates')
    await check('gates')
    await lod('close')
    await search('[data-field=query]','.lod-results [data-lod=pick][data-value="8C"]')
    await check('selected',sizes)
    await lod('start',null,'.lod-selection')
    await check('detail',sizes)
    const profile=page.locator('[data-elevation]')
    const bounds=await profile.boundingBox()
    await profile.click({position:{x:bounds.width*.32,y:bounds.height/2}})
    assert(Math.abs(Number(await page.locator('[data-field=at]').inputValue())-320)<8)
    await lod('back')
    await lod('tab','lifts')
    await check('lifts')
    await lod('tab','places')
    await check('places')
    await lod('place','cabin','.lod-results')
    await check('place')
    await lod('navigate')
    await check('external-map-dialog')
    await lod('close')
    await lod('back')
    await lod('tab','guide')
    await check('guide')
    await lod('side','genting')
    await check('genting')
    await lod('planner')
    await check('planner',sizes)
    await page.locator('[data-field=to]').selectOption('8C')
    await check('destination')
    await lod('plan-mode','custom')
    await check('custom')
  }else if(view==='resort'){
    await open('resort','yunding')
    await check('home',sizes)
    await action('library')
    await locale()
    await check('library')
    await action('modal-close')
    await action('info')
    await check('guide')
    await click('#modal [data-action=data]')
    await check('credits')
    await action('modal-close')
    await action('weather')
    await check('weather')
    await action('weather')
    await action('layers')
    await check('layers')
    await action('layers')
    await action('index')
    await check('index',sizes)
    await search('.lookup input','[data-item="8C"]')
    await check('detail',sizes)
    await action('follow')
    await action('locator')
    await check('follow',sizes)
    await action('ride')
    await check('lift')
    await action('tour')
    await check('tour')
    await action('home')
    await action('screening')
    await check('show')
  }else if(view==='plan'){
    await open('plan','yunding')
    await locale()
    await check('all',sizes)
    await search('.sheet-search','button[data-trace="8C"]')
    assert.equal(await page.locator('button[data-trace="8C"]').getAttribute('aria-pressed'),'true')
    await check('route',sizes)
    await click('[data-zoom=in]')
    assert(await page.locator('#flat-map.magnified').count())
    await click('[data-zoom=reset]')
    assert.equal(await page.locator('#flat-map.magnified').count(),0)
  }else if(view==='stops'){
    const guides=readdirSync(new URL('../src/lodge/stops/',import.meta.url))
    for(const file of guides.filter(name=>name.endsWith('.ts'))){
      const resort=file.slice(0,-3)
      id=prefix+'-'+resort
      await open('mountain',resort,{tab:'guide'})
      await page.locator('.lod-feature').waitFor()
      await check(resort)
      const items=await page.locator('.lod-feature [data-lod=place]').evaluateAll(rows=>rows.map(row=>row.dataset.value))
      assert(items.length)
      for(const item of items){
        await lod('place',item,'.lod-feature')
        await page.locator('.lod-description').waitFor()
        await check(resort+'-'+item)
        await lod('back')
      }
    }
  }else throw Error('Unknown view '+view)
}

try{
  for(const driver of [chromium,webkit]){
    if(!engines.includes(driver.name()))continue
    const browser=await driver.launch(driver===chromium?{channel:'chrome'}:{})
    try{
      for(const lang of languages)for(const view of screens){
        const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',hasTouch:true,isMobile:true,reducedMotion:'reduce',deviceScaleFactor:1})
        page.setDefaultTimeout(10000)
        page.on('pageerror',error=>fail(error.message))
        page.on('console',msg=>{if(msg.type()==='error')fail(msg.text().slice(0,160))})
        page.on('response',response=>{if(response.status()>=400)fail(response.status()+' '+response.url())})
        try{await run(page,lang,view,driver.name())}catch(error){fail(error.message)}
        finally{await page.close()}
        console.log('Checked',driver.name(),lang,view)
        writeFileSync(join(out,'report.json'),JSON.stringify({checks,failures},null,2))
      }
    }finally{await browser.close()}
  }
}finally{await site.close()}
console.log('Checked',checks.length,'states. Issues',failures.length,'in',out)
assert(checks.length&&!failures.length)
