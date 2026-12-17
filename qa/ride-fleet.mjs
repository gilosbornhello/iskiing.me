import { strict as assert } from 'node:assert'
import { launch,surface,open,click,shot,errors } from './ride-qa.mjs'

const browser=await launch()
const engine=process.env.RIDE_WEBKIT?'webkit':'chrome'
try {
  const page=await surface(browser,844,390,true,true)
  page.on('console',m=>{
    if (/INVALID_OPERATION|buffer.*too small|INVALID_VALUE/.test(m.text())) errors.push(m.text())
  })
  const phase=name=>page.locator('#ride[data-phase="'+name+'"]').waitFor({state:'attached'})
  const check=async()=>{
    await page.waitForTimeout(130)
    const status=await page.locator('#stage').evaluate(el=>el.getContext('webgl2').getError())
    assert.equal(status,0)
    assert.deepEqual(errors,[])
  }
  const move=async key=>{
    await page.keyboard.press('KeyR')
    await page.locator('#rd-dialog select').selectOption(key)
    await click(page,'new-route')
    await phase('running')
    assert.equal(new URL(page.url()).searchParams.get('route'),key)
    await check()
    console.log('entered',key,await page.locator('#rd-route').innerText())
  }
  const movie=async()=>{
    await page.waitForTimeout(850)
    await page.keyboard.press('KeyZ')
    await phase('replay')
    await page.keyboard.press('Digit3')
    const seek=page.locator('[data-replay]')
    await seek.focus()
    await page.keyboard.press('Home')
    await check()
    await page.keyboard.press('End')
    await page.keyboard.press('KeyZ')
    await phase('running')
    await page.keyboard.press('Digit1')
  }
  await open(page,'view=play&resort=dolomiti&route=01&gear=board&auto=1')
  await phase('running')
  for (const key of ['82','01','83']) {
    await move(key)
    await movie()
  }
  for (const line of ['L151','L55']) {
    await move(line)
    await page.keyboard.press('Digit2')
    await click(page,'rate')
    await check()
    await click(page,'skip')
    await page.waitForFunction(()=>document.querySelector('#ride').dataset.lift==='false')
    await page.keyboard.press('Digit1')
    await check()
  }
  await move('82')
  await page.keyboard.press('KeyM')
  await page.locator('[data-do=change][data-value=race]').click()
  await phase('ready')
  await click(page,'start')
  await phase('running')
  await movie()
  await page.keyboard.press('KeyM')
  await page.locator('[data-do=change][data-value=play]').click()
  await phase('ready')
  await move('01')
  await shot(page,'fleet-'+engine,320)
  const rides=await page.evaluate(()=>rideRecords)
  console.log('routes',rides.map(r=>r.route))
  assert.equal(rides.filter(s=>s.lifts===1).length,2)
  await check()
} finally {await browser.close()}
