/**
 * Start Vite, then run node qa/ride-locales.mjs.
 * Optional RIDE_LANGS=ar,es RIDE_FLOWS=touch,desktop,lift,fork,race,finish,switch
 * RIDE_WEBKIT=1 selects WebKit. RIDE_SHOTS=1 saves each measured view.
 * Uses the actual simulator, gesture events and keyboard, without a fixture.
 */
import { strict as assert } from 'node:assert'
import { launch,surface,open,shot,errors } from './ride-qa.mjs'

const langs=(process.env.RIDE_LANGS??'zh,en,ja,es,ar').split(',')
const flows=new Set((process.env.RIDE_FLOWS??'touch,desktop,lift,fork,race,finish,switch').split(','))
const browser=await launch()
const checks=[]
const problems=[]
const starts={zh:'开始滑行',en:'Start',ja:'滑走開始',es:'Empezar',ar:'انطلق'}
const names={zh:'向日葵',en:'Sunflower',ja:'ヒマワリ',es:'Girasol',ar:'دوّار الشمس'}
const phone=[[390,844],[320,568],[568,320],[844,390]]
const computer=[[901,650],[1131,720],[1280,720]]
const mobile=()=>surface(browser,390,844,true,true)
const phase=(p,name)=>p.locator('#ride[data-phase="'+name+'"]').waitFor({state:'attached'})
const panel=(p,name)=>p.locator('#ride[data-menu="'+name+'"] #rd-dialog[open]').waitFor()
const take=(p,action,scope='#ride')=>p.locator(scope+' [data-do="'+action+'"]:visible').first().tap()
const dialog=(p,action)=>take(p,action,'#rd-dialog')

// Test the actual rendered order as well as the language of text and labels.
// The camera controls can change but physical left, right and meters may not.
function inspect(language) {
  const root=document.querySelector('#ride')
  const active=root.querySelector('#rd-dialog[open]')||root
  const issues=new Set()
  const visible=e=>e.offsetWidth>0&&e.offsetHeight>0&&getComputedStyle(e).visibility==='visible'
  const nodes=sel=>[...active.querySelectorAll(sel)].filter(visible)
  const label=n=>n.id||n.dataset.do||n.dataset.hold||n.className||n.tagName
  const residue=language==='ja'?/滑行暂停|重新开始|选择线路|选择动作|玩法|刹车|继续滑行|双板|当前路线|隐藏界面|雪服|向日葵|已复制|可接管|滑动摇杆/:/[\u3400-\u9fff]/
  const bad=value=>{
    if(value&&((language!=='zh'&&residue.test(value))||/\{[a-z]+\}/i.test(value)))issues.add('untranslated '+value.trim().slice(0,88))
  }
  bad(root.getAttribute('aria-label'))
  bad(document.querySelector('#stage').getAttribute('aria-label'))
  for(const n of active.querySelectorAll('*')) {
    if(n.closest('[data-lang-slot]'))continue
    for(const a of ['title','aria-label','aria-valuetext','placeholder'])bad(n.getAttribute(a))
    for(const node of n.childNodes)if(node.nodeType===3)bad(node.nodeValue)
  }
  if(active!==root) {
    for(const n of nodes('.rd-panel-head,.rd-panel-body,button,a,.rd-grid,.rd-stats b,.rd-choice span,.rd-profile,.rd-row,.rd-foot,.rd-tabs,.rd-cta,.rd-splits')) {
      if(n.scrollWidth>n.clientWidth+2)issues.add('overflow '+label(n)+' '+(n.scrollWidth-n.clientWidth)+'px')
      if(n.matches('button,a')&&n.scrollHeight>n.clientHeight+2)issues.add('vertical overflow '+label(n))
    }
    if(document.documentElement.dir==='rtl'&&getComputedStyle(active).direction!=='rtl')issues.add('dialog lost RTL')
    for(const n of nodes('input[type=range]'))if(getComputedStyle(n).direction!=='ltr')issues.add('profile reversed')
  } else {
    const blocks=nodes('.rd-title,.rd-tools,.rd-next,.rd-timing,.rd-gauge,.rd-overview,.rd-actions,.rd-start .rd-primary,.rd-start small,.rd-thumbs button,.rd-keyboard,.rd-joy button,.rd-stance,.rd-lift,.rd-playback')
    for(let i=0;i<blocks.length;i++) {
      const a=blocks[i].getBoundingClientRect()
      if(a.left<-.5||a.top<-.5||a.right>innerWidth+.5||a.bottom>innerHeight+.5)issues.add('off screen '+label(blocks[i]))
      if(blocks[i].scrollWidth>blocks[i].clientWidth+2)issues.add('overflow '+label(blocks[i]))
      for(let j=0;j<i;j++) {
        const b=blocks[j].getBoundingClientRect()
        const w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
        if(w>3&&h>3)issues.add('overlap '+label(blocks[i])+' '+label(blocks[j])+' '+Math.ceil(w)+'×'+Math.ceil(h))
      }
    }
    for(const n of nodes('button,input')) {
      const a=n.getBoundingClientRect()
      if(!n.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)))issues.add('covered '+label(n))
    }
    const stick=nodes('[data-hold=stick]')[0],brake=nodes('[data-hold=brake]')[0]
    if(stick&&brake&&stick.getBoundingClientRect().x>brake.getBoundingClientRect().x)issues.add('stick reversed')
    for(const n of nodes('.rd-keyboard,.rd-gauge,#rd-dots,.rd-course,input[type=range]'))if(getComputedStyle(n).direction!=='ltr')issues.add('reversed '+label(n))
  }
  return [...issues]
}

async function check(page,lang,name,sizes) {
  for(const [width,height] of sizes??[[page.viewportSize().width,page.viewportSize().height]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(null)))))
    const id=lang+'-'+name+'-'+width+'x'+height
    const issues=await page.evaluate(inspect,lang)
    checks.push(id)
    if(issues.length) {
      console.error(id,issues)
      problems.push([id,...issues])
    }
    if(issues.length||process.env.RIDE_SHOTS)await shot(page,'i18n-'+id,15)
  }
}

async function play(page,lang,touch) {
  const query='view=play&resort=chongli&route=8C&gear=board&at=.12&time=sunset&lang='+lang
  await open(page,query)
  await phase(page,'ready')
  assert.equal(await page.locator('html').getAttribute('dir'),lang==='ar'?'rtl':'ltr')
  assert.equal(await page.locator('#rd-start').innerText(),starts[lang])
  assert((await page.locator('#rd-route').innerText()).includes(names[lang]))
  await check(page,lang,'ready',touch?phone:computer)
  if(!touch) {
    await page.keyboard.press('ArrowUp')
    await phase(page,'running')
    await page.keyboard.press('KeyB')
    await page.locator('.rd-tools [data-do=gear] span').filter({hasText:({zh:'双板',en:'Skis',ja:'スキー',es:'Esquís',ar:'زلاجات'})[lang]}).waitFor({state:'attached'})
    await page.keyboard.press('KeyV')
    await panel(page,'cameras')
    await check(page,lang,'cameras')
    await page.locator('#rd-dialog [data-do=camera][data-value="3"]').click()
    await page.keyboard.press('KeyJ')
    await panel(page,'trail')
    await check(page,lang,'trail')
    await page.keyboard.press('Escape')
    await phase(page,'running')
    await page.keyboard.press('KeyR')
    await panel(page,'segments')
    await check(page,lang,'segments')
    return
  }
  await take(page,'start')
  await phase(page,'running')
  await page.locator('[data-hold=jump]').tap()
  await page.waitForFunction(()=>parseInt(document.querySelector('#rd-length').textContent)>2)
  await take(page,'pause')
  await panel(page,'pause')
  const selector=page.locator('[data-lang-slot] select')
  assert.equal(await selector.inputValue(),lang)
  assert.deepEqual(await selector.locator('option').evaluateAll(options=>options.map(o=>o.value)),
    ['auto','zh','en','ja','es','ar'])
  await check(page,lang,'pause',phone)
  await dialog(page,'gear')
  await panel(page,'gear')
  await page.locator('#rd-dialog [data-do=equip][data-value="skis"]').tap()
  await page.locator('#rd-dialog [data-do=suit]').nth(1).tap()
  await check(page,lang,'gear',[[320,568]])
  await dialog(page,'close')
  await panel(page,'pause')
  await page.locator('#rd-dialog [data-do=time][data-value=night]').tap()
  await dialog(page,'snow')
  await dialog(page,'sound')
  await check(page,lang,'settings')
  for(const name of ['help','mode','cameras']) {
    await dialog(page,name)
    await panel(page,name)
    await check(page,lang,name)
    await dialog(page,'close')
  }
  await dialog(page,'trail')
  await check(page,lang,'trail')
  await dialog(page,'segments')
  await panel(page,'segments')
  await page.locator('.rd-profile input').press('End')
  const url=new URL(await page.locator('#rd-share input').inputValue())
  assert.equal(url.searchParams.get('lang'),lang)
  assert.equal(url.searchParams.get('route'),'8C')
  await check(page,lang,'segments')
  await dialog(page,'close')
  await panel(page,'pause')
  await dialog(page,'trick')
  await check(page,lang,'trick')
  await dialog(page,'lessons')
  await check(page,lang,'lessons',[[320,568],[568,320],[844,390]])
  await page.locator('#rd-dialog [data-do=learn][data-value=extreme]').tap()
  await phase(page,'running')
  await check(page,lang,'demo',phone)
  await page.locator('[data-hold=push]').tap()
  await page.locator('.rd-actions [data-do=cruise][aria-pressed=false]').waitFor()
  await page.locator('.rd-actions [data-do=replay]:enabled').waitFor()
  await take(page,'replay','.rd-actions')
  await phase(page,'replay')
  await take(page,'play-replay')
  await take(page,'play-rate')
  await check(page,lang,'replay',[[320,568],[844,390]])
  await take(page,'stop-replay')
  await phase(page,'running')
  await take(page,'pause')
  await dialog(page,'restart')
  await phase(page,'running')
  await check(page,lang,'restart')
}

async function lift(page,lang) {
  await open(page,'view=play&resort=yunding&route=L1&lang='+lang)
  await phase(page,'ready')
  await check(page,lang,'lift-ready',phone)
  await take(page,'start')
  await take(page,'seat')
  await take(page,'rate')
  await check(page,lang,'lift',phone)
  await take(page,'skip')
  await page.locator('#ride[data-lift=false]').waitFor({state:'attached'})
  await check(page,lang,'lift-end')
}

async function fork(page,lang) {
  await open(page,'view=play&resort=yunding&route=6A&at=.182&lang='+lang)
  await phase(page,'ready')
  await check(page,lang,'junction',phone)
  await take(page,'stay','.rd-next')
  await page.locator('.rd-next [data-do=choose][data-value="6B"]').waitFor()
  await page.keyboard.press('KeyE')
  await take(page,'start')
  await page.waitForFunction(()=>document.querySelector('#rd-route').textContent.startsWith('6B'),null,{timeout:18000})
  await check(page,lang,'next-run')
}

async function switchLanguages() {
  const page=await mobile()
  await open(page,'view=play&resort=chongli&route=8C&gear=board&at=.12&lang='+langs[0])
  const sequence=langs.length>1?[...langs.slice(1),langs[0]]:[langs[0]==='zh'?'ar':'zh',langs[0]]
  for(const lang of sequence) {
    await take(page,'pause')
    await panel(page,'pause')
    const select=page.locator('[data-lang-slot] select')
    await select.scrollIntoViewIfNeeded()
    assert(await select.evaluate(n=>{
      const r=n.getBoundingClientRect()
      return n===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    }),'language control is not tappable')
    await select.selectOption(lang)
    await page.waitForURL(url=>url.searchParams.get('lang')===lang)
    await phase(page,'ready')
    const q=new URL(page.url()).searchParams
    for(const [key,value] of Object.entries({resort:'chongli',route:'8C',gear:'board',view:'play'}))assert.equal(q.get(key),value)
    assert.equal(Number(q.get('at')),.12)
    assert.equal(await page.evaluate(()=>localStorage.getItem('iskiing.language')),lang)
    assert.equal(await page.locator('#rd-start').innerText(),starts[lang])
    assert((await page.locator('#rd-route').innerText()).includes(names[lang]))
    await check(page,lang,'switch')
  }
  await page.close()
}

async function race(page,lang) {
  await open(page,'view=race&resort=yunding&route=1A&gear=board&lang='+lang)
  await phase(page,'ready')
  await check(page,lang,'race',phone)
  if(!flows.has('finish'))return
  await page.keyboard.down('w')
  await phase(page,'running')
  await check(page,lang,'racing')
  await page.locator('#ride[data-phase=finished]').waitFor({timeout:150000,state:'attached'})
  await page.keyboard.up('w')
  assert.equal(await page.evaluate(()=>window.rideRecords.length),1)
  await check(page,lang,'results',phone)
  await dialog(page,'review')
  await panel(page,'review')
  assert.equal(await page.locator('.rd-splits tbody tr').count(),8)
  await check(page,lang,'review',phone)
  await dialog(page,'close')
  await dialog(page,'replay')
  await phase(page,'replay')
  await take(page,'stop-replay')
  await panel(page,'result')
  await dialog(page,'restart')
  await phase(page,'running')
  assert.equal(await page.evaluate(()=>window.rideRecords.length),1)
}

try {
  for(const lang of langs) {
    if(flows.has('touch')||flows.has('lift')||flows.has('race')||flows.has('fork')) {
      const page=await mobile()
      if(flows.has('touch'))await play(page,lang,true)
      if(flows.has('lift'))await lift(page,lang)
      if(flows.has('fork'))await fork(page,lang)
      if(flows.has('race'))await race(page,lang)
      await page.close()
    }
    if(flows.has('desktop')) {
      const page=await surface(browser)
      await play(page,lang,false)
      await page.close()
    }
    console.log(lang,'complete,',checks.length,'views measured')
  }
  if(flows.has('switch'))await switchLanguages()
  assert.deepEqual(errors,[])
  assert.deepEqual(problems,[])
  console.log('Passed',checks.length,'ride views in',langs.join(', '))
} finally {
  await browser.close()
}
