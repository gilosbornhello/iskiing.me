/** Render the real globe for link previews, including the counter labels
 * that correspond to this build's snapshot. Run against the packaged site. */
import {chromium} from 'playwright'
import {preview} from '../qa/service.mjs'
import sharp from 'sharp'

const service=await preview()
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1200,height:630},locale:'zh-CN',deviceScaleFactor:2,reducedMotion:'reduce'})
  await page.goto(service.url+'?view=earth&resort=chongli')
  await page.addStyleTag({content:`
    .e-hero{height:630px!important}
    .e-nav,.e-tools,.e-start,.o-controls,.o-hint,.e-tiles,.e-footer,.e-discover{display:none!important}
    .e-hero .e-header{height:148px}
    .e-hero .is-mark{transform:scale(1.32);transform-origin:left}
    .e-hero .e-copy{height:314px}
    .e-hero .e-heading h1{font-size:82px;margin:28px 0 32px -3px}
    .e-hero .e-facts{font-size:14px}
    .e-hero .e-copy:before{content:'';position:absolute;inset:-160px auto -180px -12%;width:63%;background:linear-gradient(90deg,#06112470,#03102588 72%,transparent);z-index:-1}
    .e-hero .e-sup{font-size:15px}
    .e-hero .e-heading:after{content:'www.iskiing.me';position:absolute;bottom:-74px;left:0;color:#c1cde5;font:650 18px Manrope,Arial,sans-serif;letter-spacing:.02em}
  `})
  await page.locator('.o-earth[data-hd=ready]').waitFor({timeout:12000})
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
  const shot=await page.screenshot()
  const info=await sharp(shot).resize(1200,630).jpeg({quality:88,mozjpeg:true}).toFile('public/globe.jpg')
  console.log('Link preview',info.size,'bytes')
}finally{await browser.close();await service.close()}
