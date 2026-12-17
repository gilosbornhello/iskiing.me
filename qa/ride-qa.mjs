import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'

export const base = process.env.RIDE_URL ?? 'http://127.0.0.1:5173/'
export const output = join(process.env.OSSTACK_SCRATCH_ROOT || join(tmpdir(),'osstack'),'iskiing-ride-v2')
export const errors=[]
export async function launch() {
  await mkdir(output,{recursive:true})
  if (process.env.RIDE_WEBKIT) return webkit.launch({headless:true})
  return chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
}
export async function surface(browser,width=1360,height=830,touch=false,wechat=false) {
  const ua=process.env.RIDE_ANDROID?
    'Mozilla/5.0 (Linux; Android 13; Mobile; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 XWEB/1160 MicroMessenger/8.0.47 NetType/WIFI Language/zh_CN':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.42(0x18002a32) NetType/WIFI Language/zh_CN'
  const page=await browser.newPage({viewport:{width,height},locale:'zh-CN',hasTouch:touch,isMobile:touch,
    deviceScaleFactor:Number(process.env.RIDE_DPR||1),
    userAgent:wechat?ua:undefined})
  page.setDefaultTimeout(9500)
  // Keep long races alive while other contributors edit modules on the
  // shared Vite server. This only catches Vite's local HMR socket.
  if (page.routeWebSocket && /^http:\/\/(localhost|127\.0\.0\.1):5173\//.test(base)) {
    await page.routeWebSocket(/^ws:\/\/(localhost|127\.0\.0\.1):5173\/\?token=/,ws=>ws.send('{"type":"connected"}'))
  }
  page.on('pageerror',e=>{console.log('pageerror',e.stack);errors.push(e.message)})
  page.on('console',e=>{if (['warning','error'].includes(e.type())) console.log(e.type(),e.text().slice(0,800))
    if (e.type()==='error'||/Shader Error|THREE.WebGLProgram/i.test(e.text())) errors.push(e.text().slice(0,500))})
  await page.addInitScript(()=>{
    window.rideRecords=[]
    window.addEventListener('iskiing:run',e=>window.rideRecords.push(e.detail))
  })
  if (process.env.RIDE_FIXTURE) {
    assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1)[:/]/)
    await page.route(/\/src\/main\.ts(?:\?.*)?$/,route=>route.fulfill({
      contentType:'application/javascript',body:"import '/qa/ride-fixture.ts'"
    }))
  }
  return page
}

export async function open(page,query) {
  console.log('open',query)
  await page.goto(base+'?'+query,{waitUntil:'domcontentloaded'})
  await page.locator('body[data-ready="true"] #ride').waitFor({state:'attached',timeout:28000})
  assert.equal(errors.length,0)
}
export function control(page,action) {
  return page.locator('#ride [data-do="'+action+'"]:visible').first()
}
export async function click(page,action) { await control(page,action).click() }
export async function shot(page,id,delay=170) {
  await page.waitForTimeout(delay)
  const data=await page.screenshot({path:join(output,id+'.jpg'),type:'jpeg',quality:90})
  assert(data.length>5500,'image empty')
  console.log('shot',id,Math.round(data.length/1024)+'KiB')
}
