/** Reference plates from the same released site used in the browser tests. */
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {preview} from './service.mjs'

const target='docs/plates/'
const errors=[]
const captures=[
  // Label / query / size / seconds to run / camera drag (yaw, elevation) / scroll.
  ['cover','cinema=1&paused=1',1920,1120],
  ['home','paused=1',1600,1000],
  ['map','cinema=1&map=1&labels=1&paused=1',1600,1150],
  ['numbered','cinema=1&map=1&labels=1&paused=1',1520,900],
  ['chair','view=loop&camera=eye&vehicle=chair&at=.38&paused=1',1440,900],
  ['cabin','view=loop&camera=eye&vehicle=cabin&at=.38&paused=1',1440,900],
  ['detail','route=1A&paused=1',1400,870],
  ['first-person','view=ski&route=1A&at=.232&camera=eye&cinema=1',1060,660,1.4],
  ['nocturne','view=ski&route=1A&at=.213&cinema=1&time=night&snow=1',1060,660,1.5],
  ['hotel','view=show&shot=15&paused=0',1280,720,3.14],
  ['loops','view=ride&route=L1&at=.195&cinema=1&time=sunset',1060,660,1.5],
  ['chase','view=ski&route=1A&at=.088',1360,824,2.6],
  ['eye','view=ski&route=1A&at=.242&camera=eye',1360,824,1.6],
  ['ride','view=loop&at=.078&time=sunset',1360,824,1.8],
  ['dark','time=night&paused=1',1480,850],
  ['HP','view=ski&route=HP&at=.065&cinema=1',1080,680,2.21],
  ['SS','view=ski&route=SS&at=.411&cinema=1',1080,680,3.11,-1.1,-.12,-205],
  ['PGS','view=ski&route=PGS&at=.186&cinema=1',1080,680,1.6],
  ['SX','view=ski&route=SX&at=.175&cinema=1',1080,680,1.1],
  ['SBX','view=ski&route=SBX&at=.222&cinema=1',1080,680,1.2],
  ['MO','view=ski&route=MO&at=.118&cinema=1',1080,680,3.91],
  ['AE','view=ski&route=AE&at=.278&cinema=1',1080,680,4.82,0,0,-202],
  ['phone','view=ski&route=22D&at=.61&locator=1',390,844,1.4],
  ['village','view=show&shot=15&paused=0',1440,760,2.55],
]
await mkdir(target,{recursive:true})
const local=await preview(),browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
  for(const [label,q,w,h,duration=0,angle=0,pitch=0,scroll=0] of captures){
    if(process.env.STILLS&&!process.env.STILLS.split(',').includes(label))continue
    const p=await browser.newPage({viewport:{width:w,height:h},locale:'zh-CN',reducedMotion:duration?'no-preference':'reduce',deviceScaleFactor:w<500||['map','numbered'].includes(label)?2:1})
    const t=Date.UTC(2026,11,16,8)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
    await p.clock.install({time:new Date(t)})
    await p.clock.pauseAt(new Date(t+2000))
    await p.goto(local.url+'?'+q)
    await p.waitForSelector('body[data-ready=true]')
    await p.evaluate(()=>document.fonts.ready)
    await p.clock.fastForward(41)
    await p.waitForTimeout(490)
    if(angle||pitch){
      await p.mouse.move(w*.5,h*.5)
      await p.mouse.down()
      await p.mouse.move(w*(.5-angle/4.45),h*(.5+pitch/2.25),{steps:7})
      await p.mouse.up()
    }
    if(scroll)await p.mouse.wheel(0,scroll)
    for(let i=0;i<Math.max(1,Math.round(duration*25));i++)await p.clock.fastForward(40)
    await p.waitForTimeout(130)
    if(label==='map'||label==='numbered')assert.equal(await p.locator('#numbers button:visible').count(),45)
    await p.screenshot({path:target+label+'.jpg',type:'jpeg',quality:93})
    await p.close()
    assert.deepEqual(errors,[])
    console.log(label)
  }
}finally{await browser.close();await local.close()}
