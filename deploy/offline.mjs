/** Turn the already built, tested static site into a single double-clickable file.
 * Use no dependency server and preserve the application's normal origin settings. */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { strict as assert } from 'node:assert'

const dir=process.argv[2]||'build/miniature'
const outfile='release/云顶滑雪公园.html'
const read=p=>readFileSync(join(dir,p))
const base64=p=>read(p).toString('base64')
const types={'.txt':'text/plain;charset=utf-8','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json',
  '.webp':'image/webp','.bin':'application/octet-stream','.glb':'model/gltf-binary'}
const mime=p=>types[extname(p)]||'application/octet-stream'
const encoded=p=>'data:'+mime(p)+';base64,'+base64(p)
const allFiles=path=>readdirSync(join(dir,path),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))
  .flatMap(d=>d.isDirectory()?allFiles(path+'/'+d.name):[path+'/'+d.name])

let html=read('/index.html').toString('utf8')
html=html.replace(/<script defer data-loader[^>]+><\/script>/,'')
const expected=allFiles('/assets').filter(k=>k.endsWith('.js')&&!k.includes('/launch-'))
assert.equal(expected.length,1,'The offline edition expects a single bundled entry.')
assert(!html.includes('modulepreload'),'External imports would break file://.')
html=html.replace(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g,(_,href)=>{
  const css=read(href).toString().replace(/url\((['"]?)(\/assets\/[^"')]+)\1\)/g,(_m,_q,file)=>'url('+encoded(file)+')')
  return '<style>'+css+'</style>'
})
html=html.replace(/<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/,(_,src)=>{
  // Inlining avoids file:// module fetch restrictions. Protect HTML raw text end tags.
  const js=read(src).toString().replace(/<\/script/gi,'<\\/script')
  return '<script type="module">'+js+'</script>'
})
html=html.replaceAll('url(/preview.jpg)','url("'+encoded('/preview.jpg')+'")')
html=html.replaceAll('href="/mountain.svg"','href="'+encoded('/mountain.svg')+'"').replace('src="/mountain.svg"','src="'+encoded('/mountain.svg')+'"')
  .replace('<noscript>请启用 JavaScript 体验三维雪场。<img src="/preview.jpg"',()=>'<noscript>请启用 JavaScript 体验三维雪场。<img src="'+encoded('/preview.jpg')+'"')
// Runtime assets are read from non-executable, MIME-typed blocks at the end of <body>.
const blocks=['/mountain.svg','/preview.jpg','/credits.txt',...allFiles('/resorts/yunding')].map(path=>{
  assert(/^[a-zA-Z0-9/_.-]+$/.test(path))
  return `<script type="application/octet-stream" id="asset:${path}" data-mime="${mime(path)}">${base64(path)}</script>`
})
html=html.replace('</body>',()=>blocks.join('\n')+'\n</body>')
assert(!html.includes('crossorigin src="/assets/'))
mkdirSync('release',{recursive:true})
writeFileSync(outfile,html)
console.log(outfile,(statSync(outfile).size/1024**2).toFixed(2),'MiB')

