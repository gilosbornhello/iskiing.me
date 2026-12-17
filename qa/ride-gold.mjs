/** Drive the real joystick using the visible white dot and gate aperture.
 * No simulator references, altered clock or hidden state. */
import { strict as assert } from 'node:assert'
import { launch,surface,open,shot,click,errors } from './ride-qa.mjs'
const browser=await launch()
const platform=process.env.RIDE_WEBKIT?'webkit':'chrome'
try {
  const page=await surface(browser,844,390,true,true)
  const query=process.env.RIDE_QUERY||'view=race&resort=yunding&route=1A&gear=board'
  const suffix=process.env.RIDE_NAME||platform+'-'+new URLSearchParams(query).get('gear')
  await open(page,query)
  const joystick=await page.locator('[data-hold="stick"]').boundingBox()
  const x=joystick.x+.5*joystick.width, y=joystick.y+.5*joystick.height
  const radius=.33*joystick.width
  const axis=a=>a===0?0:Math.sign(a)*(.088+.85*Math.abs(a))
  await page.mouse.move(x,y)
  await page.mouse.down()
  const start=Date.now()
  let visible='',prev=0
  while (Date.now()-start<78000) {
    const hud=await page.evaluate(()=>{
      if (document.querySelector('#ride').dataset.phase==='finished') return
      const text=selector=>document.querySelector(selector).textContent
      const mid=selector=>{
        const box=document.querySelector(selector).getBoundingClientRect()
        return box.left+box.width/2
      }
      const rail=document.querySelector('.rd-course').getBoundingClientRect()
      const err=rail.width?(mid('#rd-aperture')-mid('#rd-line'))/rail.width:0
      return {s:text('#rd-length'),title:text('#rd-aim').split(' · ')[0],hits:text('#rd-hits'),
        score:text('#rd-score'),kmh:text('#rd-speed'),err}
    })
    if (!hud) break
    if (visible!==hud.title) {
      visible=hud.title
      console.log(hud)
      if (visible.includes('3')) await shot(page,'gold-mid-'+suffix,5)
    }
    let turn=Math.max(-.8,Math.min(.8,hud.err*3.05))
    if (Math.abs(turn)<.01) turn=0
    if (Math.abs(prev-turn)>.003 || Date.now()-start<330) {
      await page.mouse.move(x+radius*axis(turn),y-radius*axis(.42))
      prev=turn
    }
    await page.waitForTimeout(33)
  }
  await page.mouse.up()
  const records=await page.evaluate(()=>window.rideRecords)
  console.log(records)
  await shot(page,'gold-finish-'+suffix)
  assert.equal(records.length,1)
  const r=records[0]
  assert.equal(r.gates,8)
  assert.equal(r.combo,8)
  assert.equal(r.falls,0)
  assert.equal(r.medal,'gold')
  assert(r.complete)
  await click(page,'review')
  const table=page.locator('.rd-splits')
  await table.waitFor()
  assert.equal(await table.locator('tbody tr').count(),8)
  assert.equal(await table.locator('[data-gate=miss]').count(),0)
  const subtotal=await table.locator('tbody tr td:nth-child(5)').evaluateAll(cells=>cells.reduce((s,c)=>s+Number(c.textContent),0))
  assert.equal(r.score,subtotal)
  await shot(page,'gold-detail-'+suffix)
  await page.setViewportSize({width:320,height:568})
  await shot(page,'gold-detail-narrow-'+suffix)
  assert(await table.evaluate(t=>t.getBoundingClientRect().right<innerWidth),'review overflowed on narrow portrait screen')
  await table.locator('[data-do=watch-gate]').last().click()
  await page.locator('#ride[data-phase=replay]').waitFor({state:'attached'})
  await shot(page,'gold-rewatch-'+suffix,280)
  await page.keyboard.press('KeyZ')
  await table.waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.rd-result').waitFor()
  assert.equal(await page.evaluate(()=>window.rideRecords.length),1)
  await page.setViewportSize({width:844,height:390})
  await click(page,'restart')
  await page.locator('#rd-ghost').waitFor()
  await shot(page,'gold-ghost-'+suffix,1200)
  await page.keyboard.down('ArrowDown')
  await page.waitForFunction(()=>document.querySelector('#rd-speed')?.textContent==='0')
  await shot(page,'gold-ghost-pass-'+suffix,320)
  await page.keyboard.press('Digit2')
  await shot(page,'gold-ghost-eye-'+suffix,160)
  await page.keyboard.up('ArrowDown')
  assert.deepEqual(errors,[])
} finally {await browser.close()}
