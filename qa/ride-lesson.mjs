/** Start and change lesson traces on a running slope using only public UI. */
import {strict as assert} from 'node:assert'
import {launch,surface,open,click,shot,errors} from './ride-qa.mjs'
const browser=await launch()
const engine=process.env.RIDE_WEBKIT?'webkit':'chrome'
try {
  const page=await surface(browser,390,844,true,true)
  const phase=state=>page.locator('#ride[data-phase="'+state+'"]').waitFor({state:'attached'})
  const technique=name=>page.locator('#rd-dialog [data-do="learn"][data-value="'+name+'"]')
  const distance=async()=>parseInt(await page.locator('#rd-length').textContent())
  const openMenu=async()=>{
    await click(page,'trick')
    await click(page,'lessons')
    await page.locator('.rd-lessons').waitFor()
  }
  await open(page,'view=play&resort=yunding&route=1A&gear=skis&at=.23&suit=%230cbfa9')
  await openMenu()
  await shot(page,engine+'-lessons')
  const entries=[['carve','单板'],['short','双板'],['leaf','单板'],['parallel','双板'],['extreme','单板'],['race','双板']]
  let previous=0
  for(const [i,[key,gear]] of entries.entries()) {
    if(i>0) await openMenu()
    if(i===1) {
      await page.setViewportSize({width:844,height:390})
      await shot(page,engine+'-lessons-wide')
    }
    await technique(key).click()
    await phase('running')
    await page.waitForFunction(gear=>document.querySelector('.rd-stance').textContent.includes(gear),gear)
    await page.waitForTimeout(i===0?1250:450)
    assert.equal(new URL(page.url()).searchParams.get('skill'),key)
    assert((await distance())>previous,'switching demonstration reset position')
    previous=await distance()
    if(i===0||i===1) await shot(page,engine+'-learn-'+key)
    await page.keyboard.down('ArrowRight')
    await page.waitForTimeout(135)
    await page.keyboard.up('ArrowRight')
    await page.waitForFunction(()=>/跟线|向左|向右/.test(document.querySelector('.rd-stance')?.textContent))
    if(i===1) await shot(page,engine+'-trace')
    await page.keyboard.press('KeyJ')
    const url=new URL(await page.locator('#rd-share input').inputValue())
    assert.equal(url.searchParams.get('route'),'1A')
    assert.equal(url.searchParams.get('skill'),key)
    assert.equal(url.searchParams.get('suit'),'#0cbfa9')
    assert.equal(url.searchParams.get('auto'),null)
    await page.keyboard.press('Escape')
    await page.keyboard.press('KeyP')
    await page.waitForFunction(()=>document.querySelector('.rd-stance')?.textContent.includes('示范'))
    console.log(key,gear,'at',await distance())
  }
  await openMenu()
  await click(page,'leave-lesson')
  await phase('running')
  assert.equal(new URL(page.url()).searchParams.get('skill'),null)
  assert.equal(await page.locator('.rd-stance').isVisible(),false)
  assert.equal(await page.evaluate(()=>window.rideRecords.length),0)
  assert.deepEqual(errors,[])
  console.log(engine,'six live lessons, practice lines and handover passed')
} finally { await browser.close() }
