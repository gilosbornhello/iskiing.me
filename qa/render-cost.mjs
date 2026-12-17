/** Fixed-step rendering samples. Instrument the browser only, never the public site. */
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {preview,workspace} from './service.mjs'

const frames=[
  ['overview',''],
  ['detail','route=1A'],
  ['ski','view=ski&route=1A&at=.264'],
  ['glide','view=ski&route=5A&at=.47'],
  ['pipe','view=ski&route=HP&at=.32'],
  ['air','view=ski&route=AE&at=.415'],
  ['chair','view=ride&route=L1&vehicle=chair&camera=eye&at=.38'],
  ['dark','view=ski&route=1A&at=.55&time=night&snow=1&camera=eye',true],
  ['race','view=ski&route=SBX&at=.18',true],
]
const folder=workspace('render')
const local=await preview(process.env.COST_SITE)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const errors=[],rows=[]
console.log('Samples',folder)
try{
  for(const [name,q,mobile=false] of frames){
    if(process.env.COST_CASES&&!process.env.COST_CASES.split(',').includes(name))continue
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1240,height:760},
      deviceScaleFactor:mobile?2:1,locale:'zh-CN',isMobile:mobile,hasTouch:mobile})
    const now=Date.UTC(2026,11,16,8)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
    await p.clock.install({time:new Date(now)})
    await p.clock.pauseAt(new Date(now+1000))
    await p.addInitScript(()=>{
      // Identical weather on repeated runs makes pixel comparisons meaningful.
      let seed=4723277
      Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
      const proto=WebGL2RenderingContext.prototype
      window.resetStats=()=>window.stats={draws:0,triangles:0,subBytes:0}
      window.resetStats()
      for(const op of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','bufferSubData']){
        const base=proto[op]
        proto[op]=function(...a){
          const s=window.stats
          if(op==='bufferSubData')s.subBytes+=a[4]?a[4]*a[2].BYTES_PER_ELEMENT:a[2].byteLength
          else{
            s.draws++
            const count=op.includes('Arrays')?a[2]:a[1]
            const n=op.endsWith('Instanced')?a.at(-1):1
            if(a[0]===this.TRIANGLES)s.triangles+=count*n/3
          }
          return base.apply(this,a)
        }
      }
    })
    await p.goto(local.url+'?cinema=1&paused=0&'+q)
    await p.locator('body[data-ready=true]').waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await p.clock.fastForward(41)
    await p.waitForTimeout(450)
    for(let i=0;i<31;i++)await p.clock.fastForward(40)
    await p.evaluate(()=>window.resetStats())
    const count=10
    for(let i=0;i<count;i++)await p.clock.fastForward(40)
    const totals=await p.evaluate(()=>window.stats)
    const data=Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,Math.round(v/count)]))
    assert(data.draws>0&&data.triangles>10000&&data.subBytes>0)
    rows.push({name,...data})
    console.log(name,JSON.stringify(data))
    await p.screenshot({path:join(folder,name+'.png'),animations:'disabled'})
    await p.close()
    assert.deepEqual(errors,[])
  }
  await writeFile(join(folder,'results.json'),JSON.stringify(rows,null,2))
  if(!process.env.COST_BASELINE){
    for(const row of rows){
      assert(row.subBytes<512*1024,row.name+' dynamic uploads exceed the steady-frame budget')
      assert(row.triangles<2600000,row.name+' triangle budget exceeded')
    }
  }
}finally{await browser.close();await local.close()}
