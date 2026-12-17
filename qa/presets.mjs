/** Follow every published loopback link, including rapid back-to-back visits. */
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {preview} from './service.mjs'

const local=await preview()
const raw=await readFile('README.md','utf8')
const links=[...new Set(raw.match(/http:\/\/127\.0\.0\.1:4173\/[^)]*/g))]
const rounds=Number(process.env.REPEATS||2)
assert(Number.isInteger(rounds)&&rounds>=1&&rounds<=5)
assert(links.length>=30)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const errors=[]
try{
  const p=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push([m.location().url,m.text().slice(0,140)])})
  p.on('requestfailed',r=>errors.push([r.url(),r.failure()?.errorText]))
  p.on('request',r=>{
    if(!r.url().startsWith(local.url)&&!/^(data|blob):/.test(r.url()))errors.push(r.url())
  })
  for(let r=0;r<rounds;r++){
    for(const value of links){
      const link=value.replace('http://127.0.0.1:4173/',local.url)
      const q=new URL(link).searchParams,v=q.get('view')||'home'
      const exp=['sequence','ski','ride','loop'].includes(v)?'follow':v
      await p.goto(link,{waitUntil:'domcontentloaded'})
      await p.locator('body[data-ready=true],.error').first().waitFor()
      const d=await p.locator('body').evaluate(b=>({...b.dataset}))
      assert.equal(d.view,exp,link)
      if(v==='sequence')assert.equal(d.sequence,'true',link)
      if(v==='loop')assert.equal(d.circuit,'true',link)
      if(q.get('camera')==='eye')assert.equal(d.eye,'true',link)
      if(q.get('time'))assert.equal(d.time,q.get('time'),link)
      if(v==='show'||q.get('cinema')==='1')assert.equal(d.cinema,'true',link)
      if(v==='plan')assert.equal(await p.locator('.sheet-row').count(),45)
      if(exp==='follow')assert((await p.locator('.journey-title').innerText()).trim().length>0)
      await p.evaluate(()=>document.fonts.ready)
      assert.deepEqual(errors,[])
    }
    console.log('Round',r+1,links.length,'published URLs passed')
  }
}finally{
  await browser.close()
  await local.close()
}
