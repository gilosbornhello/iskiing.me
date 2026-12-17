import { strict as assert } from 'node:assert'
import { launch,surface,open,shot,errors } from './ride-qa.mjs'
const browser=await launch()
try {
  const page=await surface(browser,852,393,true,true)
  const throttle=Number(process.env.RIDE_THROTTLE||1)
  if (throttle>1 && !process.env.RIDE_WEBKIT) {
    const session=await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate',{rate:throttle})
  }
  const cases=process.env.RIDE_CASES?.split(',')??['yunding','chongli','qianhai','whistler','dolomiti']
  for(const area of cases) {
    const start=Date.now()
    await open(page,'view=play&resort='+area+'&auto=1&gear=board')
    const load=Date.now()-start
    const measure=await page.evaluate(async()=>{
      const gl=document.querySelector('#stage').getContext('webgl2')
      const dbg=gl.getExtension('WEBGL_debug_renderer_info')
      const gpu=dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      const intervals=[]
      const then=performance.now()
      let prev=then
      await new Promise(resolve=>{
        const sample=now=>{
          if(now-then>600)intervals.push(now-prev)
          prev=now
          if(now-then>4700)resolve()
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      intervals.sort((a,b)=>a-b)
      return {gpu,fps:Math.round(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)),
        p95:Math.round(intervals[Math.floor(intervals.length*.95)]),
        run:document.querySelector('#rd-route').textContent,
        seconds:document.querySelector('#rd-timer').textContent,
        canvas:document.querySelector('#stage').width}
    })
    console.log({area,load,throttle,...measure})
    await shot(page,'perf-'+area,100)
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
