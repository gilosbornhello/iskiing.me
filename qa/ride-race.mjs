import { strict as assert } from 'node:assert'
import { launch,surface,open,click,shot,errors } from './ride-qa.mjs'
const browser=await launch()
try {
  const page=await surface(browser,844,390,true,true)
  await open(page,process.env.RIDE_QUERY||'view=race&resort=yunding&route=1A&gear=board')
  await page.evaluate(()=>{
    const gl=document.querySelector('#stage').getContext('webgl2'),dbg=gl.getExtension('WEBGL_debug_renderer_info')
    window.gpu=dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
    window.times=[]
    const f=t=>{window.times.push(t);requestAnimationFrame(f)};requestAnimationFrame(f)
  })
  console.log('gpu',await page.evaluate(()=>window.gpu))
  const then=Date.now()
  await page.keyboard.down('w')
  let shots=0
  for (let i=0;i<90;i++) {
    await page.waitForTimeout(1300)
    const v=await page.evaluate(()=>{
      const text=s=>document.querySelector(s)?.textContent
      const n=times.length,t=times.at(-1)-times[0]
      times.length=0
      return {phase:document.querySelector('#ride').dataset.phase,s:text('#rd-length'),t:text('#rd-timer'),
        fps:Math.round((n-1)*1000/t),speed:text('#rd-speed'),score:text('#rd-score'),hits:text('#rd-hits')}
    })
    console.log('elapsed',((Date.now()-then)/1000).toFixed(1),v)
    if (v.phase==='finished') break
    if (parseFloat(v.s)>[25,110,364,470][shots]) {
      await shot(page,'race-'+shots++,10)
    }
  }
  await page.keyboard.up('w')
  await shot(page,'race-end')
  const results=await page.evaluate(()=>window.rideRecords)
  console.log('results',results,'saved',await page.evaluate(()=>localStorage.getItem('iskiing.history')?.slice(0,300)))
  assert.equal(results.length,1)
  assert.equal(results[0].complete,true)
  assert.equal(results[0].distance,500)
  await click(page,'review')
  await page.locator('.rd-splits').waitFor()
  assert.equal(await page.locator('[data-gate=miss]').count(),8-results[0].gates)
  assert(results[0].gates<8)
  await shot(page,'race-breakdown')
  await click(page,'close')
  await click(page,'replay')
  await shot(page,'race-movie')
  await page.keyboard.press('KeyZ')
  await click(page,'restart')
  await shot(page,'race-again',1300)
  assert.deepEqual(errors,[])
}finally{ await browser.close() }
