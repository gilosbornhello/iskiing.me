
/** Exercise the public build with keyboard focus and in-browser WCAG checks. */
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {preview,workspace} from './service.mjs'
const site=await preview()
const out=workspace('earth-access')
const engine=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
  const p=await engine.newPage({viewport:{width:1360,height:822},locale:'zh-CN',reducedMotion:'reduce'})
  const script=await readFile('node_modules/axe-core/axe.min.js','utf8')
  const issues=[]
  let checked=0
  const audit=async section=>{
    checked++
    await p.waitForTimeout(230)
    const result=await p.evaluate(async()=>(await axe.run(document,{runOnly:{
      type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']
    }})).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>[n.target,n.failureSummary])})))
    if(result.length)await p.screenshot({path:out+'/'+section+'.png'})
    for(const r of result){
      console.log(section,r.id,r.nodes.length,JSON.stringify(r.nodes.slice(0,2)))
      issues.push(r)
    }
  }
  p.setDefaultTimeout(8000)
  await p.goto(site.url)
  await p.locator('body[data-ready=true]').waitFor()
  await p.evaluate(script)
  await audit('earth')
  const light=p.locator('[data-action=night]')
  await light.press('Enter')
  assert.equal(await light.getAttribute('aria-pressed'),'true')
  await light.press('Enter')
  await p.locator('.e-search').focus()
  await p.keyboard.press('Enter')
  await p.locator('body[data-view=search]').waitFor()
  await p.waitForFunction(()=>document.activeElement?.matches('input[type=search]'))
  await audit('search')
  await p.keyboard.press('Escape')
  assert(await p.locator('.e-search').evaluate(b=>document.activeElement===b))
  for(const name of ['passport','expedition','challenge','cinema','trials','guide','map']){
    await p.locator('[data-section='+name+']:visible').first().click()
    await p.locator('body[data-view='+name+']').waitFor()
    await audit(name)
    if(name==='trials'){
      await p.locator('[data-tab=skills]').click()
      await audit('skills')
    }
    if(name==='map'){
      const large=p.locator('[data-map=full]')
      await large.click()
      await p.keyboard.press('Escape')
      assert.equal(await large.getAttribute('aria-pressed'),'false')
      assert.equal(await large.getAttribute('aria-label'),'全屏')
      await p.locator('.a-quick [data-id=chongli]').click()
      await audit('detail')
      await p.locator('.a-snapshot [data-map=trace]').click()
      await p.locator('[data-line="0"]').waitFor()
      await audit('trace')
      await p.locator('.a-toolbar [data-map=travel]').click()
      await p.locator('[data-stop]').first().waitFor()
      await audit('stations')
      await p.keyboard.press('Escape')
      await p.locator('[data-mode=detail]').waitFor()
      await p.keyboard.press('Escape')
      await p.locator('[data-mode=browse]').waitFor()
    }
    await p.keyboard.press('Escape')
    await p.locator('body[data-view=earth]').waitFor()
  }
  for(const view of ['china','featured','running','world']){
    await p.goto(site.url+'?view='+view)
    await p.locator('body[data-ready=true][data-view='+view+']').waitFor()
    await p.evaluate(script)
    if(view==='china'){
      await p.locator('[data-area-filter="新增"]').press('Enter')
      assert.equal(await p.locator('.c-shelf article').count(),38)
    }else if(view==='featured'){
      await p.locator('.c-select input').fill('Niseko')
      await p.locator('[data-area=niseko]').waitFor()
    }else if(view==='world'){
      await p.locator('.w-filter input').fill('Niseko')
      await p.locator('.w-stop[data-area=niseko]').waitFor()
    }else{
      await p.locator('.c-filters input').fill('吉克普林')
      await p.locator('[data-area=hemu]').waitFor()
    }
    await audit(view)
  }
  console.log('Keyboard and',checked,'WCAG checks',issues.length,'issues',out)
  assert.equal(issues.length,0)
}finally{await engine.close();await site.close()}
