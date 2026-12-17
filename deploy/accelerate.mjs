/** Build-only optimization. All URLs are immutable by content. Run after Vite,
 * before offline.mjs. The portable model remains independent of this path. */
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'
import { split } from './split.mjs'

const root='dist'
const file=(prefix,data,ext='bin')=>{
  const digest=createHash('sha256').update(data).digest('hex').slice(0,16)
  const path=`/assets/${prefix}-${digest}.${ext}`
  write(root+path,data)
  return path
}
const bytes=data=>gzipSync(data,{level:2}).length
const {starter,detail}=await split()
const baseURL=file('mountain',starter)
const hdURL=file('detail',detail)
const launch=file('launch',read('deploy/launch.js','utf8')+'\n','js')
const artwork=await sharp(read('public/preview.jpg')).resize(480).webp({quality:47}).toBuffer()
const image='data:image/webp;base64,'+artwork.toString('base64')
const icon='data:image/svg+xml;base64,'+read('public/mountain.svg').toString('base64')
const script=`<script defer data-loader src="${launch}" data-starter="${baseURL}" data-starter-size="${starter.length}" data-detail="${hdURL}" data-detail-size="${detail.length}"></script>`
let html=read(root+'/index.html','utf8')
assert(!html.includes('data-loader'),'Run a fresh Vite build first')
const css=html.match(/<link rel="stylesheet"[^>]+>/g)||[]
assert(css.length>0)
for(const style of css)html=html.replace(style,'')
html=html.replace(/url\(["']?\/preview\.jpg["']?\)/g,'url("'+image+'")')
  .replace('href="/mountain.svg"','href="'+icon+'"')
  .replace('<style id="critical">',script+'\n    <style id="critical">')
  .replace('</body>',css.join('\n')+'\n  </body>')
assert(html.includes('data:image/webp'))
write(root+'/index.html',html)
console.log('gzip bytes (level 2) · HTML',bytes(html),'base',bytes(starter),'HD additions',bytes(detail))
assert(bytes(html)<29000,'Critical HTML budget exceeded')
assert(bytes(starter)<1700000,'First mountain budget exceeded')
