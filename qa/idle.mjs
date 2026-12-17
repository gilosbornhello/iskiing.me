/** Check for unnecessary GPU submissions while the visitor is inspecting a still. */
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {preview,workspace} from './service.mjs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'

const folder=workspace('idle')
const local=await preview()
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const errors=[]
async function exercise(offline){
  const p=await browser.newPage({viewport:{width:980,height:620},locale:'zh-CN',
    reducedMotion:offline?'reduce':'no-preference',offline})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))})
  await p.addInitScript(()=>{
    window.draws=0
    const proto=WebGL2RenderingContext.prototype
    for(const op of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const base=proto[op]
      proto[op]=function(...args){
        window.draws++
        return base.apply(this,args)
      }
    }
  })
  const base=offline?pathToFileURL(resolve('release/云顶滑雪公园.html')).href:local.url
  const name=offline?'reduced-file':'paused-web'
  const pos=()=>p.locator('#journey-progress').inputValue()
  const read=()=>p.evaluate(()=>window.draws)
  async function stopped(tag){
    await p.waitForTimeout(offline?510:3050)
    const n=await read()
    assert(n>0)
    const before=await pos()
    await p.waitForTimeout(1000)
    const extra=(await read())-n
    console.log(name,tag,'draw calls in the idle second',extra)
    assert.equal(await pos(),before)
    assert.equal(extra,0)
  }
  async function snapshot(tag){
    const bytes=await p.screenshot({type:'jpeg',quality:85,path:join(folder,name+'-'+tag+'.jpg')})
    assert(bytes.length>15000,name+' '+tag+' looks blank')
    return createHash('sha256').update(bytes).digest('hex')
  }
  await p.goto(base+'?view=ski&route=1A&at=.56'+(offline?'':'&paused=1'))
  await p.locator('body[data-ready=true]').waitFor()
  await stopped('initial')
  const first=await snapshot('initial')
  assert.equal(first,await snapshot('same'))
  const submitted=await read()
  await p.locator('#journey-progress').fill('260')
  await p.waitForFunction(n=>window.draws>n,submitted)
  assert.equal(await pos(),'260')
  await stopped('scrub')
  assert.notEqual(first,await snapshot('scrub'))
  const restart=await p.evaluate(()=>{
    const slider=document.querySelector('#journey-progress')
    document.querySelector('[data-action=restart]').click()
    return [slider.valueAsNumber,slider.style.getPropertyValue('--played')]
  })
  assert.deepEqual(restart,[0,'0%'],'Progress reset should not wait for the next animation frame')
  const resized=await read()
  await p.setViewportSize({width:1060,height:680})
  await p.waitForFunction(n=>window.draws>n,resized)
  const frames=await read()
  await p.mouse.move(520,340)
  await p.mouse.wheel(0,-250)
  await p.waitForFunction(n=>window.draws>n,frames)
  await p.locator('[data-action=weather]:visible').first().click()
  await p.locator('[data-time-choice=night]').click()
  await p.locator('body[data-time=night]').waitFor()
  await stopped('night')
  await snapshot('night')
  const frozen=await pos()
  const beforeReset=await read()
  await p.evaluate(()=>new Promise((resolve,reject)=>{
    const canvas=document.querySelector('#stage')
    const loss=canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    if(!loss){reject(new Error('No context loss extension'));return}
    const t=setTimeout(()=>reject(new Error('GL context recovery timed out')),15000)
    canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>loss.restoreContext(),250),{once:true})
    canvas.addEventListener('webglcontextrestored',()=>{clearTimeout(t);resolve()},{once:true})
    loss.loseContext()
  }))
  await p.waitForFunction(n=>window.draws>n,beforeReset)
  await p.locator('#loader[hidden]').waitFor({state:'attached'})
  await stopped('after reset')
  assert.equal(await pos(),frozen)
  await snapshot('recovered')
  await p.keyboard.press('ArrowRight')
  const last=await pos()
  await p.locator('button[data-action=play]:visible').first().click()
  await p.waitForFunction(v=>document.querySelector('#journey-progress').value!==v,last)
  await p.waitForTimeout(500)
  assert(Number(await pos())-Number(last)<32,'paused interval leaked into simulation')
  await p.close()
}
try{
  console.log('Idle evidence',folder)
  await exercise(false)
  await exercise(true)
  assert.deepEqual(errors,[])
  console.log('Idle frame preserved and redraws resumed after timeline, resize, zoom, night, keyboard and play.')
}finally{
  await browser.close()
  await local.close()
}
