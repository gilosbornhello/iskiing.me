/** On a paused incline, a late cabin load must repaint without playing. */
import {strict as assert} from 'node:assert'
import {launch,surface,open,click,shot,errors} from './ride-qa.mjs'
const browser=await launch()
const engine=process.env.RIDE_WEBKIT?'webkit':'chrome'
let release=()=>{}
try {
  const page=await surface(browser,844,390,true,true)
  let requested=0
  const hold=new Promise(resolve=>{release=resolve})
  await page.route('**/global/cabins.glb*',async route=>{
    requested++
    await hold
    await route.continue()
  })
  await page.addInitScript(()=>{
    window.interiorUpdates=0
    document.addEventListener('iskiing:invalidate',()=>window.interiorUpdates++)
  })
  await open(page,'view=play&resort=chongli&route=8C&paused=1')
  await page.waitForTimeout(320)
  assert.equal(requested,0,'skiing fetched the optional cabin package')
  await open(page,'view=play&resort=chongli&route=LY1&camera=eye&at=.32&paused=1')
  const phase=state=>page.locator('#ride[data-phase="'+state+'"]').waitFor({state:'attached'})
  await phase('ready')
  await page.waitForTimeout(370)
  assert.equal(requested,1)
  const before=await page.screenshot()
  await shot(page,engine+'-before-cabin')
  release()
  await page.waitForFunction(()=>window.interiorUpdates===1)
  await phase('ready')
  await shot(page,engine+'-inside-cabin',410)
  const after=await page.screenshot()
  assert(!before.equals(after),'a stopped camera never got the interior')
  assert(await page.evaluate(()=>window.rideRecords.length===0))
  await click(page,'start')
  await phase('running')
  await click(page,'skip')
  await page.waitForFunction(()=>window.rideRecords.length===1)
  assert.equal(await page.evaluate(()=>window.rideRecords[0].lifts),1)
  assert.deepEqual(errors,[])
  console.log(engine,'deferred cabin drew on a suspended camera and the lift recorded once')
} finally { release();await browser.close() }
