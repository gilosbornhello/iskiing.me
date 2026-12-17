/** Exercise the actual gallery with two entries. The second fixture reuses the
 * geometry deliberately. It exists ONLY in an isolated temporary build. */
import {strict as assert} from 'node:assert'
import {build} from 'vite'
import {chromium} from 'playwright'
import {access,cp,mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {preview,workspace} from './service.mjs'
import {resorts,publicItems,itemKey,isPublic} from '../src/data/resorts.ts'

const run=promisify(execFile)
const directory=workspace('gallery')
const out=join(directory,'dist')
console.log('Isolated gallery build',directory)
for(const tag of ['id','base'])assert.equal(new Set(resorts.map(r=>r[tag])).size,resorts.length)
for(const r of resorts){
  assert(/^[a-z][a-z0-9-]*$/.test(r.id))
  assert.equal(r.base,'/resorts/'+r.id)
  const folder='public'+r.base
  const a=JSON.parse(await readFile(folder+'/atlas.json','utf8'))
  const items=publicItems(a)
  const ids=new Set(items.map(itemKey))
  assert.equal(ids.size,items.length)
  assert.deepEqual(r.counts,[a.routes.filter(isPublic).length,a.lifts.filter(l=>l.id!=='T').length,
    a.routes.filter(p=>p.level==='park'&&!p.variantOf).length])
  assert(a.routes.some(x=>x.id===r.hero))
  assert(ids.has('L'+r.lift))
  for(const shot of [...r.tour,...r.show]){
    assert(!shot.path||ids.has(shot.path))
    assert(shot.duration>0)
  }
  for(const key of [...r.highlights??[],...Object.keys(r.anchors??{})])assert(ids.has(key))
  for(const [key,v] of Object.entries(r.anchors??{}))assert(v>=0&&v<=1,key)
  await access('public'+r.cover)
  for(const file of ['model.glb','atlas.json','forest.bin','shadow.webp','lighting.webp','locator.webp','survey.json'])await access(join(folder,file))
}
const key='qa-mountain'
const title='仅验收用的第二展位'
const marker='export const findResort='
await build({
  mode:'miniature',logLevel:'error',build:{outDir:out,emptyOutDir:true},
  plugins:[{name:'gallery-fixture',enforce:'pre',
    transform(text,filename){
      if(filename!==resolve('src/data/resorts.ts'))return
      assert(text.includes(marker))
      const patch=`resorts.push({...resorts[0],id:'${key}',name:'${title}',base:'/resorts/${key}',hero:'5A',lift:'5',
        cover:'/resorts/${key}/small.jpg',region:'本机 · 测试',english:'LOCAL TEST ONLY'})
        `
      return text.replace(marker,patch+marker)
    }}]
})
const second=join(out,'resorts',key)
await cp(join(out,'resorts',resorts[0].id),second,{recursive:true})
await cp(join(out,'preview.jpg'),join(second,'small.jpg'))
const atlas=JSON.parse(await readFile(join(second,'atlas.json'),'utf8'))
atlas.routes.find(p=>p.id==='5A').name='样本雪道'
await writeFile(join(second,'atlas.json'),JSON.stringify(atlas))
await mkdir(join(directory,'release'),{recursive:true})
await run(process.execPath,[resolve('deploy/offline.mjs'),out],{cwd:directory})
const portable=pathToFileURL(join(directory,'release','云顶滑雪公园.html')).href
const local=await preview(out)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
try{
  for(const base of [local.url,portable]){
    const offline=base===portable
    const page=await browser.newPage({offline,viewport:{width:1080,height:740},locale:'zh-CN'})
    page.setDefaultTimeout(12500)
    const resources=[],errors=[]
    page.on('request',r=>{
      const url=r.url()
      if(!url.startsWith(local.url)&&!/^(blob|data|file):/.test(url))errors.push(url)
      if(url.endsWith('.glb'))resources.push(new URL(url).pathname)
    })
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
    const check=async(name)=>{
      await page.locator('body[data-ready=true]').waitFor()
      assert.equal(await page.locator('h1').innerText(),name)
    }
    const click=async(action)=>page.locator('button[data-action="'+action+'"]:visible').first().click()
    await page.goto(base+'?resort=yunding&route=HP&paused=1')
    await page.locator('.detail-title',{hasText:'U 型场地'}).waitFor()
    await click('library')
    assert.equal(await page.locator('dialog .catalog').count(),resorts.length+1)
    assert((await page.locator('dialog .catalog[aria-current=true]').innerText()).includes(resorts[0].name))
    assert(!resources.some(s=>s.includes(key)))
    await page.locator('dialog [data-resort="'+key+'"]').click()
    await page.waitForURL(new RegExp('resort='+key+'$'))
    await check(title)
    assert(!new URL(page.url()).searchParams.has('route'))
    assert.equal(await page.locator('body').getAttribute('data-view'),'home')
    if(!offline)assert.deepEqual(resources,['/resorts/yunding/model.glb','/resorts/'+key+'/model.glb'])
    await click('ski')
    await page.locator('.journey-title',{hasText:'样本雪道'}).waitFor()
    await click('ride')
    await page.locator('.journey-title',{hasText:'5 号索道'}).waitFor()
    await click('home')
    await click('index')
    await page.locator('.sheet-access').click()
    await page.locator('body[data-ready=true][data-view=plan]').waitFor()
    await page.locator('.sheet-row[data-trace="5A"]').click()
    assert.match(await page.locator('.sheet-active').innerText(),/样本雪道/)
    await page.locator('.flat-jumps a').click()
    await page.locator('.detail-title',{hasText:'样本雪道'}).waitFor()
    await click('library')
    await page.locator('dialog [data-resort="yunding"]').click()
    await page.waitForURL(/resort=yunding$/)
    await check(resorts[0].name)
    await page.goto(base+'?resort='+key+'&view=sequence&list=L5,5A&route=5A&paused=1')
    await page.locator('body[data-sequence=true] .journey-title',{hasText:'样本雪道'}).waitFor()
    await page.reload()
    await page.locator('body[data-sequence=true] .journey-title',{hasText:'样本雪道'}).waitFor()
    await page.goto(base+'?view=resort&resort=unknown-test-value')
    await check(resorts[0].name)
    assert.deepEqual(errors,[])
    console.log(offline?'file':'HTTP','registry switch, independent files, direct URL, reload, map and fallback verified')
    await page.close()
  }
}finally{
  await browser.close()
  await local.close()
}
