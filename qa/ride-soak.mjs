/** Repeated route swaps on a single development canvas. The fixture exposes
 * renderer counters only. Every state change goes through the public HUD. */
import { strict as assert } from 'node:assert'
import { launch,surface,open,click,errors } from './ride-qa.mjs'

process.env.RIDE_FIXTURE='1'
const browser=await launch()
try {
  const page=await surface(browser,844,390,true,true)
  const routes=(process.env.RIDE_ROUTES||'1A,6A,L1,HP,SS,1C,L3,3A').split(',')
  const site=process.env.RIDE_SITE||'yunding'
  const loops=Math.max(3,Number(process.env.RIDE_LOOPS||7))
  const phase=state=>page.locator('#ride[data-phase="'+state+'"]').waitFor({state:'attached'})
  const stats=()=>page.evaluate(()=>window.rideMemory())
  await open(page,'view=play&resort='+site+'&route='+routes[0])
  await phase('ready')
  const baseline=await stats()
  await page.waitForTimeout(450)
  const idle=await stats()
  assert(idle.frames-baseline.frames<8,'the ready scene did not suspend')
  await page.evaluate(()=>document.dispatchEvent(new Event('iskiing:invalidate')))
  await page.waitForFunction(frame=>window.rideMemory().frames>frame,idle.frames)
  await page.waitForTimeout(330)
  assert((await stats()).frames-idle.frames<8,'refreshing a static frame kept the renderer awake')
  const history=[]
  for (let i=0;i<loops;i++) {
    for (let j=0;j<routes.length;j++) {
      await page.keyboard.press('KeyR')
      await page.locator('.rd-route-select select').selectOption(routes[j])
      await click(page,'new-route')
      await phase('running')
      await page.keyboard.press('Digit'+(1+(i+j)%7))
      await page.keyboard.press('KeyB')
      if (j%2===0) await page.keyboard.press('KeyG')
      await page.waitForTimeout(85)
    }
    await page.keyboard.press('Escape')
    await phase('paused')
    await page.waitForTimeout(300)
    const counts=await stats()
    console.log(site,'cycle',i+1,JSON.stringify(counts))
    history.push(counts)
    await page.waitForTimeout(240)
    assert.equal((await stats()).frames,counts.frames,'a paused game kept rendering')
    await click(page,'resume')
  }
  const warmed=history[1], final=history.at(-1)
  assert(final.textures<=warmed.textures+2,'textures grew with route switches')
  assert(final.geometries<=warmed.geometries+8,'geometry grew with route switches')
  assert(final.children<=warmed.children+8,'scene nodes grew with route switches')
  assert(final.programs<=warmed.programs+3,'shader programs grew with route switches')
  assert.deepEqual(errors,[])
  console.log(loops*routes.length,'route changes, idle and GPU allocation checks passed')
} finally { await browser.close() }
