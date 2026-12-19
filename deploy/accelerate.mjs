/** Build the request graph from Vite's actual chunks. The same document can
 * open a globe, a map, the original exhibit, or any one playable mountain. */
import { readFileSync as read, writeFileSync as write, readdirSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { minifySync } from 'rolldown/experimental'
import { gzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'
import { split } from './split.mjs'

const root='dist'
const bytes=data=>gzipSync(data,{level:2}).length
const revision=data=>createHash('sha256').update(data).digest('hex').slice(0,16)
const file=(prefix,data)=>{
  const path=`/assets/${prefix}-${revision(data)}.bin`
  write(root+path,data)
  return path
}
const graph=JSON.parse(read(root+'/.vite/manifest.json'))
function requests(name){
  const files=new Set()
  function add(key){
    const {file,css,imports}=graph[key]
    if(key==='index.html'||files.has(file))return
    files.add(file)
    css?.forEach(path=>files.add(path))
    imports?.forEach(add)
  }
  add('src/'+name+'.ts')
  return [...files].map(n=>'/'+n)
}
const preloads={
  world:requests('earth/world'),buddy:requests('buddy/index'),
  collection:requests('earth/china'),running:requests('earth/running'),exhibitData:requests('global/exhibit'),
  plan:requests('plan'),main:requests('main'),exhibit:requests('ui/interface'),model:requests('global/model'),lodge:requests('lodge/index'),ride:requests('ride/index'),
  earth:requests('earth/index'),panel:requests('earth/panel'),directory:requests('earth/directory'),map:requests('earth/map'),
  globe:['day','night','cloud'].map(n=>'/'+graph['src/earth/media/'+n+'.webp'].file)
}
assert(!preloads.earth.some(name=>/\/(?:main|ride|model|lodge)-/.test(name)),'Globe must not load the 3D engine')
const layers={}
for(const name of ['resorts/yunding/locator.webp','resorts/yunding/atlas.json','global/catalog.bin','global/kits.glb','global/cabins.glb','planet/outline.bin','planet/places.bin','planet/states.bin']){
  const body=read(root+'/'+name)
  layers['/'+name]=[revision(body),body.length]
}
// Bound the HTML table independently of the number of resorts. A change
// to a data group invalidates only that group, never the expensive kit.
const models=readdirSync(root+'/resorts',{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name!=='yunding'&&!d.name.startsWith('.')).map(d=>d.name).sort()
assert(models.every(id=>/^[a-z0-9-]+$/.test(id)))
for(const path of ['/resorts/','/lodge/','/global/sites/','/global/traces/','/global/transport/','/trials/','/films/']){
  const hash=createHash('sha256')
  for(const file of readdirSync(root+path,{recursive:true,withFileTypes:true}).filter(d=>d.isFile()&&!d.name.startsWith('.')).map(d=>d.parentPath+'/'+d.name).sort()){
    hash.update(file).update(read(file))
  }
  layers[path]=[hash.digest('hex').slice(0,16)]
}
const {starter,detail}=await split()
const baseURL=file('mountain',starter),hdURL=file('detail',detail)
const rawLaunch=read('deploy/launch.js','utf8')
const built=minifySync('launch.js',rawLaunch,{compress:true,mangle:true})
assert.equal(built.errors.length,0,JSON.stringify(built.errors))
const launch=built.code
assert(launch&&!launch.includes('</script'))
const artwork=await sharp(read('public/preview.jpg')).resize(212).webp({quality:42}).toBuffer()
const image='data:image/webp;base64,'+artwork.toString('base64')
const icon='data:image/svg+xml;base64,'+read('public/mountain.svg').toString('base64')
const attr=v=>JSON.stringify(v).replaceAll('&','&amp;').replaceAll("'","&#39;").replaceAll('<','&lt;')
const script=`<script data-loader data-rev="${revision(rawLaunch)}" data-starter="${baseURL}" data-starter-size="${starter.length}" data-detail="${hdURL}" data-detail-size="${detail.length}" data-files='${attr(preloads)}' data-layers='${attr(layers)}'>${launch}</script>`
let html=read(root+'/index.html','utf8')
assert(!html.includes('data-loader'),'Run a fresh Vite build first')
// Listen for entry-script failures before the module tag can report them.
// Keep its high-priority request in the head for browsers with modulepreload.
const entry=html.match(/<script type="module" crossorigin src="(\/assets\/index-[^"]+\.js)"><\/script>/)
assert(entry,'Expected a single web entry')
html=html.replace(entry[0],'<link rel="modulepreload" crossorigin href="'+entry[1]+'">')
html=html.replace(/url\(["']?\/preview\.jpg["']?\)/g,'url("'+image+'")')
  .replace('href="/mountain.svg"','href="'+icon+'"')
  .replace('</body>',()=>script+entry[0]+'\n  </body>')
assert(html.includes('data:image/webp')&&html.includes(launch))
write(root+'/index.html',html)
// The short printed URL uses the normal entry and the same CSP hash. Supply
// an initial route as data so there is no redirect or second boot document.
const demo='view=play&resort=chongli&route=8C&look=ponytail&gear=board&skill=extreme&auto=1&camera=chase&intro=carve&at=.19&paused=0&time=day&suit=%23f46332'
const tagline='在崇礼云顶，跟着单板滑手沿 8C 向日葵连续刻滑。转向就能接手。'
// Keep the response below the home page's compressed size. Use the
// actual turn from the home page without another request on a cold phone.
const still=await sharp(read('src/earth/media/tour.webp')).resize(214).webp({quality:27,effort:6}).toBuffer()
const turn='data:image/webp;base64,'+still.toString('base64')
const teaser=`<div class="load-peak" role="img" aria-label="云顶 8C 向日葵单板刻滑示范">
  <b>8C 向日葵<small>单板刻滑</small></b></div>`
const splash=`<style>
#loader .load-peak{display:flex;align-items:flex-end;background-size:cover;width:min(82vw,390px);height:min(30vh,48vw,220px);border-radius:18px;margin:22px 0;mask-image:none;-webkit-mask-image:none;mix-blend-mode:normal;overflow:hidden}
.load-peak b{width:100%;padding:35px 18px 16px;color:white;line-height:1.25;font-size:21px;background:linear-gradient(transparent,#051831a6 49%,#051831e6)}
.load-peak small{display:block;margin-top:6px;font-size:13px;font-weight:500}
@media(max-height:510px){#loader .load-peak{width:100%;height:min(50vh,22vw);margin:0}.load-peak b{font-size:18px;padding:18px 12px 10px}}
</style>`
const {main,model,ride}=preloads
const card=html.replace('data-loader data-rev=', 'data-loader data-demo="'+demo.replaceAll('&','&amp;')+'" data-rev=')
  .replace(image,turn)
  .replace('</head>',splash+'</head>')
  .replace('<div class="load-peak" aria-hidden="true"></div>',teaser)
  .replace('class="load-area">全球雪场','class="load-area">崇礼 · 密苑云顶')
  .replace(attr(preloads),attr({main,model,ride}))
  .replaceAll('爱滑雪么 · iskiing.me','爱滑雪么 · 云顶单板刻滑 | iskiing.me')
  .replace(/(<meta (?:property="og:description"|name="description") content=")[^"]+/g, '$1'+tagline)
  .replace('https://www.iskiing.me/globe.jpg?v=211','https://www.iskiing.me/carve/cover.jpg')
  .replace(/(<meta property="og:image:alt" content=")[^"]+/, '$1爱滑雪么 · 云顶单板刻滑')
  .replace('rel="canonical" href="https://www.iskiing.me/"','rel="canonical" href="https://www.iskiing.me/carve/"')
assert(card.includes('data-demo=')&&card.includes('/carve/cover.jpg')&&card.includes(launch))
assert(card.includes(teaser)&&card.includes(turn)&&!card.includes(image)&&!card.includes(attr(preloads)))
console.log('gzip start pages · home',bytes(html),'carve',bytes(card))
assert(bytes(card)<=bytes(html),'Carve page budget exceeded')
write(root+'/carve/index.html',card)
// The server sends one precompressed document. The language hint is inert
// data only: neither the inline JS hash nor any resource URL changes.
const entries=['index.html','carve/index.html']
for(const [prefix,page] of [['',html],['carve/',card]]){
  for(const hint of ['zh','en','es','ja','ar']){
    const path=prefix+'index.'+hint+'.html'
    const localized=page.replace('<html ', '<html data-region-lang="'+hint+'" ')
    assert(localized!==page&&bytes(localized)<15360,path+' startup budget')
    write(root+'/'+path,localized)
    entries.push(path)
  }
}
rmSync(root+'/.vite',{recursive:true})
console.log('gzip bytes (level 2) · HTML',bytes(html),'base',bytes(starter),'HD additions',bytes(detail))
assert(bytes(html)<15360,'Critical HTML budget exceeded')
assert(bytes(starter)<1700000,'First mountain budget exceeded')
// gzip_static serves the same files without spending CPU on each request.
// Never compress the already zipped, per-resort binary payloads a second time.
const packed=[...entries,'global/kits.glb','global/cabins.glb','resorts/yunding/atlas.json','resorts/yunding/model.glb',
  ...models.map(id=>'resorts/'+id+'/atlas.json'),
  ...models.filter(id=>readdirSync(root+'/resorts/'+id).includes('program.json')).map(id=>'resorts/'+id+'/program.json'),
  ...readdirSync(root+'/lodge').filter(n=>/\.(?:json|csv)$/.test(n)).map(n=>'lodge/'+n),
  ...readdirSync(root+'/assets').filter(n=>/\.(?:js|css|bin)$/.test(n)).map(n=>'assets/'+n)]
let saved=0
for(const path of packed){
  const raw=read(root+'/'+path)
  if(raw.length<850)continue
  const gz=gzipSync(raw,{level:9})
  if(gz.length>=raw.length*.94)continue
  write(root+'/'+path+'.gz',gz)
  saved+=bytes(raw)-gz.length
}
console.log('Precompressed · HTML',read(root+'/index.html.gz').length,'saved',saved,'bytes across packages')
