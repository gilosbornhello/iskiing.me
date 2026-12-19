/** Check mobile and desktop language routing and look for untranslated controls.
 * Run with LANGS=en VIEWS=earth,world --audit to collect diagnostics only. */
import { chromium,webkit,devices } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdirSync,writeFileSync,readFileSync } from 'node:fs'
import { preview,workspace } from './service.mjs'
const audit=process.argv.includes('--audit')
const live=process.argv.includes('--live')
const out=process.env.OUTPUT||workspace('languages')
mkdirSync(out,{recursive:true})
const site=live?{url:'https://www.iskiing.me/',close:async()=>{}}:await preview()
const issues=[]
const views=(process.env.VIEWS||'earth,world,search,map,guide,passport,challenge,expedition,trials,trials&part=skills,cinema,china,featured&zone=JP,featured&zone=EU,featured&zone=NZ,running').split(',')
const languages=(process.env.LANGS||'zh,en,ja,es,ar').split(',')
const tests=process.env.BROWSERS||'chromium,webkit'
const {total,countries,runs}=JSON.parse(readFileSync('src/data/completed.json'))
const report={}
console.log('Writing language diagnostics to',out)
try{
for(const [driver,name] of [[chromium,'Pixel 7'],[webkit,'iPhone 14']]){
  if(!tests.split(',').includes(driver.name()))continue
  const mobile=devices[name], engine=driver.name()
  const browser=await driver.launch(driver===chromium?{channel:'chrome'}:{})
  try{
    for(const lang of languages){
      const context=await browser.newContext({...mobile,locale:'zh-CN',deviceScaleFactor:1,viewport:{width:390,height:844},userAgent:mobile.userAgent+' MicroMessenger/8.0.60 NetType/WIFI'})
      const page=await context.newPage()
      page.setDefaultTimeout(live?75000:25000)
      let id=''
      const bad=detail=>{issues.push([id,detail]);console.log(id,detail.slice(0,450))}
      page.on('pageerror',e=>bad(e.message))
      page.on('response',r=>{
        if(r.status()>=400)bad(r.status()+' '+r.url())
        const key=r.url().match(/lang-(?:earth|ride|mountain|shared|trails)-(\w\w)-/)
        if(key&&key[1]!==lang)bad('Unneeded translation '+r.url())
      })
      for(const view of views){
        id=[engine,lang,view.replace(/[&=]/g,'-')].join('-')
        try{
          await page.goto(site.url+'?view='+view+'&lang='+lang,{waitUntil:'domcontentloaded'})
          await page.waitForSelector('body[data-ready=true]')
          await page.waitForTimeout(live?350:170)
          const info=await page.evaluate(()=>{
            const missing=new Set()
            const han=/[\u3400-\u9fff]/
            const inspect=s=>{if(s&&han.test(s))missing.add(s.trim().slice(0,210))}
            inspect(document.title)
            const controls=[]
            const text=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
            while(text.nextNode()){
              const parent=text.currentNode.parentElement
              if(parent?.offsetWidth&&parent.offsetHeight&&!parent.closest('[hidden],[inert],script,style,[translate=no]'))inspect(text.currentNode.textContent)
            }
            for(const el of document.querySelectorAll('a,button,[aria-label],input,select,[title]')){
              if(!el.getClientRects().length||el.closest('[hidden],[inert],script,style,[translate=no]'))continue
              for(const key of ['aria-label','placeholder','title','aria-description'])inspect(el.getAttribute(key))
              if(el.clientWidth&&el.scrollWidth>el.clientWidth+6&&!el.matches('input,select,.o-pin,.o-target,.o-minor,.a-cluster,.e-pick,.a-result-link,canvas,[role=dialog]'))
                controls.push([el.className,el.innerText?.slice(0,45),el.scrollWidth-el.clientWidth])
            }
            return {missing:[...missing],controls:controls.slice(0,9),lang:document.documentElement.lang,dir:document.dir,width:document.body.scrollWidth-innerWidth,title:document.title,metrics:[...document.querySelectorAll('.e-facts b')].map(e=>+e.textContent.replaceAll(',',''))}
          })
          report[id]=info
          if(!['zh','ja'].includes(lang)&&info.missing.length)bad('Chinese '+info.missing.join(' | '))
          if(info.width>1)bad('Horizontal overflow '+info.width)
          if(!info.lang.startsWith(lang)||info.dir!==(lang==='ar'?'rtl':'ltr'))bad('Incorrect language or text direction')
          const verifyLabels=async()=>{
            const clipped=await page.evaluate(()=>{
              const labels=document.querySelectorAll('.e-pick>span,.o-pin .o-label strong,.a-toolbar [data-map=travel]')
              return Array.from(labels).filter(e=>e.clientWidth&&
                (e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)).map(e=>e.innerText)
            })
            if(clipped.length)bad('Clipped default label '+clipped.join(' | '))
          }
          if(view==='earth'||view==='map')await verifyLabels()
          if(view==='earth'){
            assert.deepEqual(info.metrics,[countries,total,runs])
            assert.equal(await page.locator('.e-facts').getAttribute('href').then(h=>new URL(h,site.url).searchParams.get('view')),'world')
            assert.equal(await page.locator('.e-tools .locale-switch select').inputValue(),lang)
          }
          if(!process.env.NO_SHOTS)await page.screenshot({path:out+'/'+id+'.png'})
          if(['earth','world','guide','map','passport','china'].includes(view)){
            for(const [width,height] of [[320,620],[1280,780]]){
              await page.setViewportSize({width,height})
              await page.waitForTimeout(100)
              const over=await page.evaluate(()=>document.body.scrollWidth-innerWidth)
              if(over>1)bad('Overflow at '+width+'px by '+over)
              if(view==='earth'||view==='map')await verifyLabels()
              if(view==='earth'){
                for(const selector of ['.e-facts','.e-heading h1','.e-account','.e-logo','.e-tools [data-lang-slot]']){
                  const r=await page.locator(selector).boundingBox()
                  if(!r||r.x< -2||r.x+r.width>width+2)bad('Clipped '+selector+' at '+width)
                }
              }
              if(!process.env.NO_SHOTS)await page.screenshot({path:out+'/'+id+'-'+width+'.png'})
            }
            await page.setViewportSize({width:390,height:844})
          }
        }catch(err){bad(err.message)}
        writeFileSync(out+'/report.json',JSON.stringify({report,issues},null,2))
      }
      console.log('Checked',engine,lang,views.length,'pages')
      await context.close()
    }
  }finally{await browser.close()}
}
}finally{await site.close()}
console.log('Checked',Object.keys(report).length,'pages. Issues',issues.length)
if(!audit)assert.deepEqual(issues,[])
