import { strict as assert } from 'node:assert'
import { launch,surface,open,shot,click,errors } from './ride-qa.mjs'
const browser=await launch()
try {
  const page=await surface(browser,1160,690)
  const styles={
    carve:['单板刻滑','front',.24,'1A'],
    short:['双板小回转','chase',.68,'1A'],
    leaf:['单板落叶飘','front',.67,'1A'],
    race:['双板竞技','edge',.26,'1A'],
    extreme:['单板极限刻滑','front',.27,'1A'],
    parallel:['双板平行','side',.79,'1A'],
  }
  for (const [name,[label,camera,frame,route]] of Object.entries(styles)) {
    const query='view=play&auto=1&skill='+name+'&route='+route+'&at=.232&camera='+camera
    await open(page,query+'&photo=demo&frame='+frame+'&zoom=.67')
    await shot(page,'demo-'+name,140)
    await open(page,query)
    await page.waitForFunction(label=>document.querySelector('.rd-stance').textContent.includes(label),label)
    await page.keyboard.press('KeyP')
    await page.waitForFunction(()=>document.querySelector('[data-do=cruise]').getAttribute('aria-pressed')==='false')
    await page.keyboard.press('KeyK')
    await page.waitForFunction(()=>document.querySelector('[data-do=cruise]').getAttribute('aria-pressed')==='true')
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(()=>document.querySelector('[data-do=cruise]').getAttribute('aria-pressed')==='false')
    if (process.env.RIDE_WEBKIT) break
  }
  await page.keyboard.press('KeyR')
  await page.locator('.rd-profile').waitFor()
  await page.locator('select').selectOption('6A')
  await page.locator('.rd-profile input').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('PageUp')
  await page.keyboard.press('PageUp')
  const at=await page.locator('.rd-profile input').evaluate(el=>el.valueAsNumber/10000)
  const url=new URL(await page.locator('#rd-share input').inputValue())
  assert.equal(url.searchParams.get('route'),'6A')
  assert.equal(Number(url.searchParams.get('at')),at)
  await shot(page,'rd-segment')
  await click(page,'new-route')
  await page.waitForFunction(()=>document.querySelector('#rd-route').textContent.startsWith('6A'))
  assert.equal(Number(new URL(page.url()).searchParams.get('at')),at)
  await page.keyboard.press('KeyJ')
  await page.locator('#ride[data-menu=trail]').waitFor({state:'attached'})
  await page.keyboard.press('Escape')
  await page.locator('#ride[data-phase=running]').waitFor({state:'attached'})
  await page.keyboard.press('Escape')
  await page.keyboard.press('KeyM')
  await page.locator('#ride[data-menu=mode]').waitFor({state:'attached'})
  assert.deepEqual(errors,[])
} finally {await browser.close()}
