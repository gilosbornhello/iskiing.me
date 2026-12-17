/** Full uninterrupted, wall-clock traversal. Tests public UI in the production build. */
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {preview,workspace} from './service.mjs'

const night=process.env.EYE_NIGHT==='1'
const local=night?{url:pathToFileURL(resolve('release/云顶滑雪公园.html')).href,close:async()=>{}}:await preview(process.env.SEQUENCE_ROOT)
const dir=workspace(night?'sequence-portrait':'full-sequence')
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:night?{width:390,height:844}:{width:990,height:612},
  deviceScaleFactor:night?2:1,offline:night,locale:'zh-CN',hasTouch:night,isMobile:night})
const errors=[],seen=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('requestfailed',r=>errors.push(r.url()))
p.on('console',m=>{if(m.type()==='error'||/Shader Error/i.test(m.text()))errors.push(m.text().slice(0,180))})
p.on('request',r=>{if(!r.url().startsWith(local.url)&&!/^(data|blob):/.test(r.url()))errors.push(r.url())})

try{
  console.log('Test folder',dir)
  await p.goto(local.url+'?paused=1&speed=4')
  await p.locator('body[data-ready=true]').waitFor()
  await p.locator('button[data-action=index]').click()
  const plan=await p.locator('#matches .result').evaluateAll(list=>list.map(e=>e.dataset.item))
  assert.equal(plan.length,45)
  assert.equal(new Set(plan).size,45)
  if(night){
    await p.goto(local.url+'?view=sequence&time=night&snow=1&camera=eye&speed=4&paused=0')
    await p.locator('body[data-ready=true]').waitFor()
  }else await p.locator('.sequence-start').click()
  await p.locator('body[data-sequence=true]').waitFor()
  const start=Date.now()
  let last=0
  while(true){
    const elapsed=(Date.now()-start)/1000
    assert(elapsed<1650,'Unexpectedly slow loop or stalled scene')
    const {heading,title,t,locator}=await p.evaluate(()=>({
      heading:document.querySelector('.journey-head>span')?.textContent,
      title:document.querySelector('.journey-title')?.innerText,
      t:document.querySelector('#journey-progress')?.valueAsNumber,
      locator:document.querySelector('.map-footer strong')?.innerText
    }))
    const n=Number(heading?.match(/连播\s*(\d+)\s*\/\s*45/)?.[1])
    assert(n>=1&&n<=45,heading)
    assert(locator&&/m/.test(locator))
    if(n!==last){
      if(night){
        assert.equal(await p.locator('body').getAttribute('data-eye'),'true')
        assert.equal(await p.locator('body').getAttribute('data-time'),'night')
      }
      assert.equal(n,last%45+1,'Incorrect sequence index')
      const previous=seen.at(-1)
      if(previous)assert(previous.max>800,previous.title+' ended far too soon')
      if(n===1&&seen.length===plan.length){
        console.log('Full sequence resumed at start after',elapsed,'s')
        break
      }
      const id=plan[n-1]
      assert(t<200,'Unexpected start position '+t)
      const row={index:n,id,title,start:elapsed,max:t,frames:0}
      console.log(n,id,title,elapsed)
      seen.push(row)
      last=n
    }
    const cur=seen.at(-1)
    assert(t>=cur.max,'Reversed progress on '+cur.id)
    cur.max=t
    if(t>[150,510,825][cur.frames]){
      const data=await p.screenshot({path:join(dir,String(n).padStart(2,'0')+'-'+cur.id+'-'+cur.frames+'.jpg'),type:'jpeg',quality:87})
      assert(data.length>7000,'Unexpectedly empty view on '+cur.id)
      cur.frames++
    }
    assert.deepEqual(errors,[])
    await p.waitForTimeout(285)
  }
  assert.equal(seen.length,45)
  assert(seen.every(cur=>cur.frames===3))
  assert.deepEqual(errors,[])
  console.log('Completed 45 routes, 135 intermediate screenshots')
}finally{
  await writeFile(join(dir,'summary.json'),JSON.stringify({seen,errors},null,2))
  await browser.close()
  await local.close()
}
