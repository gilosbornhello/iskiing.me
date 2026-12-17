import { chromium } from 'playwright'

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1440,height:828},deviceScaleFactor:1,
    locale:'zh-CN',reducedMotion:'reduce'})
  const site=process.env.SITE||'http://127.0.0.1:5173/'
  await page.goto(site+'?cinema=1&paused=1',{waitUntil:'domcontentloaded'})
  await page.locator('body[data-ready=true][data-cinema=true]').waitFor({timeout:18000})
  await page.waitForTimeout(480)
  await page.screenshot({path:'public/preview.jpg',type:'jpeg',quality:91})
} finally {await browser.close()}

