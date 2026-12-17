import { strict as assert } from 'node:assert'
import { launch,surface,open,click,shot,errors } from './ride-qa.mjs'
const browser=await launch()
try {
  const page=await surface(browser,...(process.env.RIDE_TOUCH?[844,390,true,true]:[1360,830]))
  const query=process.env.RIDE_QUERY||'view=play&resort=yunding&route=1A'
  const id=process.env.RIDE_NAME||'run'
  await open(page,query)
  await shot(page,id+'-ready',300)
  if (!process.env.RIDE_FRAME) {
    await page.keyboard.down('w')
    await shot(page,id+'-go',1200)
    await page.keyboard.press('KeyX')
    await shot(page,id+'-air',350)
    await page.keyboard.up('w')
    await page.keyboard.press('KeyZ')
    await shot(page,id+'-replay',250)
    await page.keyboard.press('KeyZ')
    await page.keyboard.press('Escape')
    await shot(page,id+'-pause')
    await click(page,'gear')
    await shot(page,id+'-gear')
    await click(page,'resume')
    await page.keyboard.press('Digit2')
    await shot(page,id+'-eye',1000)
    await page.keyboard.press('Digit1')
    await page.keyboard.press('KeyB')
    await shot(page,id+'-board',500)
  }
  assert.deepEqual(errors,[])
}finally { await browser.close() }
