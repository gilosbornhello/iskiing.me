/** Hold the optional Yunding refinement until a skier is standing still.
 * A packaged local preview uses its normal launcher. Vite uses the same two
 * packs via the launch contract so current source can be checked pre-build. */
import {strict as assert} from 'node:assert'
import {readFileSync,readdirSync} from 'node:fs'
import {base,launch,surface,open,click,shot,errors} from './ride-qa.mjs'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost)(:|\/)/)
const dev=new URL(base).port==='5173'
const browser=await launch()
const engine=process.env.RIDE_WEBKIT?'webkit':'chrome'
try {
  const asset=kind=>{
    const file=readdirSync('dist/assets').find(p=>p.startsWith(kind+'-')&&p.endsWith('.bin'))
    assert(file,'build the local Yunding packs first')
    return readFileSync('dist/assets/'+file)
  }
  const initial=dev&&asset('mountain'), extra=dev&&asset('detail')
  for (const intact of [true,false]) {
    const page=await surface(browser,844,390,true,true)
    let requested=0,release
    const hold=new Promise(resolve=>{release=resolve})
    try {
      if (dev) {
        await page.route('**/__ride_pack__/base.bin',r=>r.fulfill({body:initial}))
        await page.addInitScript(()=>{
          const bytes=url=>fetch('/__ride_pack__/'+url+'.bin').then(r=>r.arrayBuffer())
          window.snowLaunch={first:bytes('base'),more:()=>bytes('extra'),show(){},clear(){}}
        })
      }
      await page.route(dev?'**/__ride_pack__/extra.bin':'**/assets/detail-*.bin*',async r=>{
        requested++
        await hold
        if (!intact) return r.fulfill({body:Buffer.alloc(19)})
        if (dev) return r.fulfill({body:extra})
        return r.continue()
      })
      // Count real WebGL draws on the production canvas, without forcing
      // motion or causing a redraw to read the buffer.
      await page.addInitScript(()=>{
        window.rideDraws=window.rideRefresh=0
        document.addEventListener('iskiing:invalidate',()=>window.rideRefresh++)
        const p=WebGL2RenderingContext.prototype,draw=p.drawElements
        p.drawElements=function(...args){
          if (this.canvas.id==='stage') window.rideDraws++
          return draw.apply(this,args)
        }
      })
      const count=()=>page.evaluate(()=>window.rideDraws)
      await open(page,'view=play&resort=yunding&route=1A&at=.236&gear=board&paused=1')
      await page.locator('body[data-sharpening] #ride[data-phase="ready"]').waitFor({state:'attached'})
      await page.waitForTimeout(450)
      const idle=await count()
      assert(idle>0 && requested>0)
      await page.waitForTimeout(160)
      assert.equal(await count(),idle,'the base scene failed to suspend')
      const before=await page.screenshot()
      if (intact) await shot(page,engine+'-base-snow')
      release()
      const quality=intact?'full':'standard'
      await page.waitForFunction(v=>document.body.dataset.quality===v,quality,{timeout:18000})
      await page.waitForTimeout(400)
      const current=await count()
      if (intact) {
        assert(current>idle,'loaded details did not redraw the paused frame')
        assert((await page.evaluate(()=>window.rideRefresh))>=1)
        assert(!before.equals(await page.screenshot()),'the stationary scene did not sharpen')
        await shot(page,engine+'-detailed-snow')
        assert.equal(await count(),current,'the refined scene failed to suspend')
      }
      assert.equal(await page.locator('#ride').getAttribute('data-phase'),'ready')
      assert.equal(await page.evaluate(()=>window.rideRecords.length),0)
      await click(page,'start')
      await page.waitForFunction(()=>parseInt(document.querySelector('#rd-length').textContent)>=4)
      assert.equal(await page.locator('#ride').getAttribute('data-phase'),'running')
      assert.deepEqual(errors,[])
      console.log(engine,quality,{idle,current,requested},'skier started after delayed refinement')
    } finally { release();await page.close() }
  }
} finally { await browser.close() }
