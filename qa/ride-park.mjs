import { strict as assert } from 'node:assert'
import { launch,surface,open,shot,click,errors } from './ride-qa.mjs'

const browser=await launch()
try {
  const page=await surface(browser,1100,672)
  await open(page,'view=play&resort=yunding&route=HP&auto=1&gear=board')
  const cue=(name)=>page.waitForFunction(text=>document.querySelector('.rd-flash')?.textContent.includes(text),name,{timeout:12500})
  await cue('转体')
  await shot(page,'pipe-spin',820)
  await cue('落地')
  await shot(page,'pipe-reentry',260)
  await cue('抓板')
  await page.keyboard.press('Digit4')
  await shot(page,'pipe-grab',760)
  await cue('空翻')
  await page.keyboard.press('Digit5')
  await shot(page,'pipe-flip',820)
  await page.keyboard.press('Digit1')
  await page.keyboard.press('KeyZ')
  await shot(page,'pipe-replay',1600)
  await click(page,'stop-replay')
  await page.keyboard.down('ArrowDown')
  await page.waitForFunction(()=>document.querySelector('#rd-speed')?.textContent==='0')
  await page.keyboard.up('ArrowDown')
  await shot(page,'pipe-stop')
  assert.equal(await page.locator('[data-do=cruise]').first().getAttribute('aria-pressed'),'false')
  assert.deepEqual(errors,[])
} finally {await browser.close()}
