/** Re-open the distributable archive in an empty directory, with networking disabled. */
import {chromium} from 'playwright'
import {workspace} from './service.mjs'
import {execFile} from 'node:child_process'
import {readFile,readdir,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {promisify} from 'node:util'

const run=promisify(execFile)
const root=workspace('local-demo')
const complete=process.env.COMPLETE==='1'
const archive=complete?'output/爱滑雪么-iskiing.me完整交付.zip':'release/云顶本地演示.zip'
const dir=join(root,complete?'爱滑雪么-iskiing.me':'云顶本地演示')
const address=pathToFileURL(join(dir,'开始演示.html')).href
console.log('Extracted to',root)
await run('python3',['-m','zipfile','-e',resolve(archive),root])
const sums=(await readFile(join(dir,'SHA256SUMS'),'utf8')).trim().split('\n')
for(const line of sums){
  const [sha,name]=line.split('  ')
  assert(name&&!name.startsWith('/')&&!name.includes('..'))
  const raw=await readFile(join(dir,name))
  assert.equal(createHash('sha256').update(raw).digest('hex'),sha,name)
}
const films=(await readdir(dir)).filter(f=>f.endsWith('.mp4'))
if(process.env.TWO_FILMS||complete)assert.equal(films.length,2)
if(complete){
  for(const file of ['网站与模型/Yunding-1000.blend','网站与模型/docs/云顶微缩雪场.mp4',
    '部署包/www.iskiing.me-tencent.zip','部署包/www.iskiing.me-static.zip']){
    assert((await stat(join(dir,file))).size>1000000,file)
  }
  console.log('Complete handoff checked',sums.length,'SHA-256 entries')
}
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
const context=await browser.newContext({locale:'zh-CN',offline:true})
const p=await context.newPage()
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(!/^(file|data|blob|about):/.test(r.url()))errors.push(r.url())})
p.on('console',m=>{if(m.type()==='error'||/Shader Error/.test(m.text()))errors.push(m.text())})
try{
  await p.goto(address)
  const links=await p.locator('a').evaluateAll(list=>list.map(a=>a.href))
  for(const url of links){
    const path=fileURLToPath(url)
    assert(path.startsWith(dir+'/')&&(await stat(path)).size>0,path)
  }
  await p.evaluate(async()=>{await document.fonts.ready
    await Promise.all([...document.images].map(e=>e.decode()))
    await Promise.all([...document.querySelectorAll('video')].map(e=>{const img=new Image();img.src=e.poster;return img.decode()}))
  })
  for(const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[320,568]]){
    await p.setViewportSize({width,height})
    const over=await p.evaluate(()=>document.body.scrollWidth-innerWidth)
    assert(over<2,'Horizontal overflow at '+width)
    await p.waitForTimeout(260)
    await p.screenshot({path:join(root,'entry-'+width+'.png'),fullPage:true})
  }
  console.log('Local references and 5 layouts verified',links.length,'links')
  await p.addScriptTag({path:resolve('node_modules/axe-core/axe.min.js')})
  const issues=await p.evaluate(async()=> (await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]))
  assert.deepEqual(issues,[])
  assert.equal(await p.locator('video').count(),films.length)
  const seconds=await p.locator('video').evaluateAll(movies=>Promise.all(movies.map(movie=>new Promise((accept,reject)=>{
    movie.muted=true
    movie.preload='auto'
    movie.onerror=()=>reject(new Error(movie.error.message))
    movie.onloadedmetadata=()=>{movie.currentTime=34}
    movie.onseeked=()=>accept([movie.duration,movie.videoWidth,movie.videoHeight])
    movie.load()
  }))))
  for(const [duration,w,h] of seconds)assert(Math.abs(duration-60)<.03&&w>=1280&&h>=720)
  console.log('Film probe at 34 s',seconds)
  await p.setViewportSize({width:1030,height:700})
  const targets=await p.locator('a').evaluateAll(list=>list.map((a,i)=>[i,a.href]).filter(([,url])=>/\.html(\?|$)/.test(url)))
  assert.equal(targets.length,7)
  for(const [idx,url] of targets){
    await p.locator('a').nth(idx).click()
    await p.waitForURL(url)
    await p.locator('body[data-ready=true]').waitFor()
    const view=new URL(url).searchParams.get('view')
    const expected=!view?'home':['sequence','ski','loop'].includes(view)?'follow':view
    assert.equal(await p.locator('body').getAttribute('data-view'),expected)
    if(view==='sequence')assert.equal(await p.locator('body').getAttribute('data-sequence'),'true')
    await p.goBack()
    await p.locator('.feature').waitFor()
  }
  console.log('All 7 local views and history navigation passed while offline')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
