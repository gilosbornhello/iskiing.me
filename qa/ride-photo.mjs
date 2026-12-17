import { strict as assert } from 'node:assert'
import { launch,surface,open,shot,errors } from './ride-qa.mjs'

export const scenes={
  grab:'resort=yunding&route=SS&gear=board&at=.27&camera=side&zoom=.61&frame=.5&rise=-.7',
  flip:'resort=yunding&route=AE&gear=skis&at=.21&camera=side&zoom=.69&frame=.48&time=sunset&rise=-.5',
  spin:'resort=whistler&route=R03&gear=board&at=.22&camera=edge&zoom=.87&frame=.36&suit=%23ffbd29',
  carve:'resort=chongli&route=8C&gear=skis&at=.25&camera=front&zoom=.67&frame=.64&turn=-.8',
  tuck:'resort=yunding&route=1A&gear=skis&at=.55&camera=orbit&zoom=.63&azimuth=120&frame=.91&time=night',
  brake:'resort=dolomiti&route=01&gear=board&at=.17&camera=side&zoom=.59&frame=.58&turn=-.75',
  still:'resort=yunding&route=L1&at=.35&camera=chase&time=sunset&vehicle=chair',
}
const browser=await launch()
try {
  const page=await surface(browser,1440,820)
  for(const [pose,query] of Object.entries(scenes)) {
    if (process.env.RIDE_CASES&&!process.env.RIDE_CASES.split(',').includes(pose)) continue
    await open(page,'view=play&photo='+pose+'&'+query)
    const ready=page.locator('#ride[data-clean=true][data-phase=ready]')
    await ready.waitFor({state:'attached'})
    await shot(page,'photo-'+pose)
    assert.equal(await page.locator('#ride button:visible').count(),0)
    assert.equal(await page.evaluate(()=>window.rideRecords.length),0)
    const first=await page.screenshot()
    await page.waitForTimeout(150)
    assert(first.equals(await page.screenshot()),'photo is drifting')
  }
  await page.keyboard.press('KeyH')
  await page.locator('#ride[data-clean=false]').waitFor({state:'attached'})
  assert.deepEqual(errors,[])
} finally { await browser.close() }
