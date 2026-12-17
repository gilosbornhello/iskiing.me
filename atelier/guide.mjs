/** A clickable resort directory with real screenshots and regional WeChat links.
 * npm run guide. Requires a local Chrome, a Chinese font and Python qrcode. */
import {chromium} from 'playwright'
import sharp from 'sharp'
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {collections,placeLink} from '../src/data/series.ts'
import {stories} from '../src/data/stories.ts'
import {exhibits,snapshot} from '../src/data/exhibits.generated.ts'
import {sections,ranking,nzKm,scene,cruise,carveLink,relayLink,gallery} from '../src/data/featured.ts'
import {wordmark} from '../src/brand.ts'
import {workspace} from '../qa/service.mjs'

const work=workspace('regional-atlas')
const domain='https://www.iskiing.me/'
const file=f=>pathToFileURL(resolve(f)).href
const edition='release/全球雪场'
mkdirSync(edition,{recursive:true})
// Chrome otherwise embeds every full-size WebP as lossless pixels in the PDF.
// JPEG streams are passed through directly and only the print copies change.
const artwork=new Set([...Object.values(collections).flat().map(id=>id+'/thumb')])
const printImage=id=>file(join(work,id.replace('/','-')+'.jpg'))
const cover=id=>{artwork.add(id+'/cover');return printImage(id+'/cover')}
const thumb=id=>printImage(id+'/thumb')
const mark=`<a class="logo" href="${domain}">${wordmark()}</a>`
const link=href=>domain+href.replaceAll('&','&amp;')
const regions=Object.keys(collections)
const stickers=regions.map(key=>domain+gallery(key))
const python=process.env.PYTHON||(existsSync('.venv/bin/python')?'.venv/bin/python':'python3')
const qr=JSON.parse(execFileSync(python,['-c',`
import base64,io,json,qrcode,sys
def encode(url):
    enc=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,box_size=8,border=4)
    enc.add_data(url)
    buf=io.BytesIO()
    enc.make_image(fill_color="#0b233e",back_color="white").save(buf,format="PNG")
    return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()
print(json.dumps([encode(url) for url in sys.argv[1:]]))
`,...stickers],{encoding:'utf8'}))
const nth=n=>String(n).padStart(2,'0')
const parts={CN:[9,9,9,8,8,8],JP:[10,10,10],EU:[10],NA:[10,10],NZ:[8,8,8,6]}
const destinations={CN:'genting',JP:'niseko',EU:'zermatt',NA:'whistler',NZ:'cardrona'}
const teasers={CN:'万龙、云顶、太舞、北大湖、吉克普林',JP:'二世古、藏王、野泽温泉、白马八方尾根',
  EU:'多洛米蒂、三峡谷、阿尔贝格、采尔马特',NA:'惠斯勒黑梳山、帕克城、韦尔、大天空',
  NZ:'24 座雪场，另有 6 个模拟直升机滑雪区'}
const count=Object.values(collections).flat().length
const sheetCount=1+Object.values(parts).flat().length
let current=1
const start=`<section class="page front">
 <div class="cover"><img src="${cover('wanlong')}"><div></div></div>
 <div class="banner">${mark}<span>爱滑雪么　/　${snapshot.replaceAll('-','.')}</span></div>
 <h1>精选雪场图鉴</h1>
 <p class="lede">中国 51 站　·　海外 90 站　·　单板与双板</p>
 <div class="inside">
   <div class="intro"><b>选一站出发</b><span>点地区打开图鉴，或用微信扫描右侧二维码</span></div>
   ${regions.map((key,i)=>{
     const [zh,en]=sections[key]
     return `<article>
       <a class="country" href="${link(gallery(key))}">
         <img src="${cover(destinations[key])}">
         <div><h2>${zh} <sup>${collections[key].length} 站</sup></h2>
         <small>${en.toUpperCase()}</small><p>${teasers[key]}</p></div>
       </a>
       <a class="relay" href="${link(relayLink(key))}">连播 <b>›</b></a>
       <a class="qr" href="${link(gallery(key))}"><img width="161" height="161" src="${qr[i]}"></a>
      </article>`
   }).join('')}
   <div class="note"><b>翻页可点选每一站</b><p>点雪场名称进入三维沙盘，点「连滑」自动上下山，转向或刹车即可接管。</p></div>
 </div>
 <footer><span>实机画面　·　滑行、光照与人物为模拟，不能用于实地导航</span><b>01　/　${sheetCount}</b></footer>
</section>`

function listRow(id,index,zone){
  const s=stories[id],v=exhibits[id],air=v.simulation==='air'
  const length=zone==='NZ'?nzKm[index]:Number(v.km.toFixed(1))
  const metric=air?'直升机接驳':length+' km'
  const label=air?v.runs+' 条模拟雪线':v.simulation?'拖牵 · 模拟雪线':v.runs+' 段雪道 · '+v.lifts+' 条上山线'
  return `<div class="resort">
    <a class="start" href="${link(scene('resort',id))}">
      <span class="n">${air?'✳':nth(index+1)}</span><img src="${thumb(id)}">
      <div class="resort-name"><b>${s.name}</b><small>${s.english}</small></div>
    </a>
    <a class="stats" href="${link('?view=plan&resort='+id)}"><b>${metric}</b><small>${label}</small></a>
    <div class="links"><a href="${link(placeLink(id))}">地点</a><a href="${link(scene('show',id))}">展播</a><a href="${link(scene('loop',id))}">环游</a>
      <a href="${link(cruise(id,v.plan))}">连滑</a><a href="${link(carveLink(id))}">刻滑</a>
    </div>
  </div>`
}
function method(zone,air){
  if(zone==='CN')return '按首批与新增顺序编排，里程为图上雪道段长度之和。万龙与云顶也可打开<a href="'+link(scene('show','chongli'))+'">双场合图</a>。'
  if(zone==='NZ')return air?'六处山地均为独立模拟场景，飞行和雪线为游戏设计，不参与雪道里程排名。':
    '里程和顺序参考 <a href="'+ranking+'">Skiresort 名录</a>。汉默温泉、图基诺、阿瓦基诺依照山体设计模拟雪线。'
  return '按本站收录的下坡线总长排序，交叠部分可能重复，顺序仅供浏览。'+(zone==='EU'?'联票区各地未必能直接滑通。':'')
}
function section(zone,ids,offset){
  const air=zone==='NZ'&&offset>=24
  const [zh,en]=sections[zone]
  const first=stories[ids[0]],pic=ids[0]
  const page=++current
  const range=air?'直升机滑雪 · 模拟':'第 '+nth(offset+1)+' – '+nth(offset+ids.length)+' 站'
  return `<section class="page detail">
    <div class="banner">${mark}<span>${en.toUpperCase()}　 /　 ${range}</span></div>
    <a class="head" href="${link(gallery(zone))}">
      <img src="${cover(pic)}"><div class="overlay"></div><div class="blurb"><h2>${zh} <span>${air?'模拟飞行':'雪场精选'}</span></h2>
      <p>${first.name}　/　${first.title}</p></div>
    </a>
    <div class="hint"><span>点图片或名称看沙盘　·　点里程看雪道图</span><a href="${link(relayLink(zone))}">播放${zh}全区精选　›</a></div>
    <div class="rows rows${ids.length}">${ids.map((id,i)=>listRow(id,offset+i,zone)).join('')}</div>
    <div class="fine"><p>${method(zone,air)}</p>
      <p>点「刻滑」跟随单板女生下山。点「展播」循环观看 18 个镜头。仅作模拟体验。</p></div>
    <footer><a href="${domain}global/credits.html">OpenSkiData · © OpenStreetMap 贡献者　 /　 数据与许可</a><b>${nth(page)}　/　${sheetCount}</b></footer>
  </section>`
}
const contents=regions.map(zone=>{
  let at=0
  const pieces=parts[zone].map(n=>{
    const result=section(zone,collections[zone].slice(at,at+n),at)
    at+=n
    return result
  })
  assert.equal(at,collections[zone].length)
  return pieces.join('')
}).join('')
assert.equal(current,sheetCount)
for(const item of artwork){
  const small=item.endsWith('/thumb')
  await sharp('public/resorts/'+item+'.webp')
    .resize({width:small?230:720,withoutEnlargement:true})
    .jpeg({quality:small?83:86,mozjpeg:true}).toFile(join(work,item.replace('/','-')+'.jpg'))
}
const source=join(work,'guide.html')
const font=file('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')
writeFileSync(source,`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<title>爱滑雪么　·　精选雪场图鉴　·　${count} 站</title>
<style>@font-face{font-family:Manrope;src:url("${font}");font-weight:200 850}
${readFileSync('atelier/guide.css','utf8')}</style><body>${start+contents}</body></html>`)
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1080,height:1527},deviceScaleFactor:1.5,locale:'zh-CN'})
 const failed=[]
 p.on('requestfailed',r=>failed.push(r.url()))
 await p.goto(file(source))
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
 console.log(work)
 const data=await p.evaluate(()=>{
   const boxes=[...document.querySelectorAll('.page,.resort-name b,.resort-name small,.stats,.fine,.country p,.blurb p,.links,.links a,.resort,.rows')]
   return {targets:document.querySelectorAll('a[href]').length,stations:document.querySelectorAll('.resort').length,
      overflow:boxes.filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight,e.innerText.slice(0,24)])}
 })
 console.log(JSON.stringify(data).slice(0,700))
 assert.deepEqual(failed,[])
 assert.equal(data.stations,count)
 assert.equal(await p.locator('.links a[href*="tab=places"]').count(),count)
 assert(!data.overflow.length)
 await p.pdf({path:'public/featured.pdf',printBackground:true,preferCSSPageSize:true,margin:{top:0,right:0,bottom:0,left:0},tagged:true})
 // The single-page WeChat poster is an image. Direct readers to the five scannable codes.
 await p.locator('.intro span').evaluate(e=>e.textContent='长按识别右侧二维码，打开对应地区')
 await p.locator('.relay').evaluateAll(es=>es.forEach(a=>a.innerHTML='扫码 <b>›</b>'))
 await p.locator('.note b').evaluate(e=>e.textContent='选好雪场，就能开滑')
 await p.locator('.note p').evaluate(e=>e.textContent='点「连播」看一整区的风景，点「刻滑」跟随单板女生下山，转向就能接管。')
 await p.locator('.front').screenshot({path:join(edition,'精选雪场图鉴·五区微信入口.jpg'),type:'jpeg',quality:94})
}finally{await browser.close()}
