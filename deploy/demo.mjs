/** File-based front page for a presentation laptop. No scripts in the result,
 * no dependency server and no network requests. Keep it out of the web root. */
import {readFileSync,writeFileSync,existsSync,readdirSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
const out='release'
const file='云顶滑雪公园.html'
const href=params=>file+(params?'?'+params.replaceAll('&','&amp;'):'')
const data=(path,type='image/jpeg')=>'data:'+type+';base64,'+readFileSync(path).toString('base64')
const img=key=>data('docs/plates/'+key+'.jpg')
const mark=data('public/mountain.svg','image/svg+xml')
const sans=data('dist/assets/'+readdirSync('dist/assets').find(n=>n.endsWith('.woff2')),'font/woff2')
const arrow='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const play='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 4.3c0-1.6 1.7-2.4 3-1.7l13 7.7c1.3.8 1.3 2.6 0 3.4L8 21.4c-1.3.7-3-.1-3-1.7Z"/></svg>'
const visits=[
  ['loops','坐缆车，再滑一圈','1 号索道 · 1A 曼陀罗','09:50','view=loop&time=sunset&paused=0'],
  ['first-person','跟随滑手','1A 曼陀罗 · 第一视角','03:20','view=ski&route=1A&at=0&camera=eye&locator=1&paused=0'],
  ['HP','看七条竞技路线','U 型池 · 跳台 · 追逐等','05:27','view=sequence&level=park&paused=0'],
  ['nocturne','4 倍速逛全场','夜景模拟 · 45 项连播','19:09','view=sequence&speed=4&time=night&snow=1&paused=0'],
]
const cinema=[
  ['云顶一分钟.mp4','网页实景','18 个镜头，从白昼到夜场','hotel'],
  ['云顶Blender展播.mp4','Blender 动画','11 个镜头，原比例与自然光','jump'],
].filter(([f])=>existsSync(join(out,f)))
const files=[
  ['云顶微缩雪场项目说明.pdf','项目说明','PDF · 9 页'],
  ['云顶雪道全图.pdf','雪道全图','PDF · A3'],
  ['雪道核对.csv','雪道核对','CSV · 40 行'],
  ['索道核对.csv','索道核对','CSV · 6 行']
]
const css=readFileSync('deploy/demo.css','utf8')
const content=`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>云顶滑雪公园 · 本地演示 | iSkiing.me</title>
<link rel="icon" href="${mark}">
<style>@font-face{font-family:Manrope;src:url('${sans}') format('woff2');font-weight:200 800;font-display:swap}
${css}</style>
</head>
<body>
<main>
<div class="hero">
<header class="frame">
  <div class="logo"><img width="37" height="32" src="${mark}" alt="">iSkiing<span>.me</span></div>
  <span class="collection">微缩雪场图鉴 <i>/</i> 01</span>
</header>
<section class="frame feature" aria-labelledby="name">
  <div class="blurb"><p class="eyebrow">河北　·　张家口　·　崇礼</p>
    <h1 id="name">云顶滑雪公园</h1>
    <p class="en" lang="en">YUNDING SNOW PARK</p>
    <p class="facts">32 条编号雪道<i></i>5 条主索道<i></i>1 ∶ 1000</p>
    <div class="cta"><a class="primary" href="${href('')}">进入 3D 沙盘 ${arrow}</a><a href="${href('view=show&paused=0')}">${play} 自动展播 <span>03:22</span></a></div>
  </div>
  <div class="scene"><img src="${img('cover')}" alt="云顶微缩沙盘全景"></div>
</section></div>
<div class="frame">
<section class="visits">
  <div class="section"><h2>选一段旅程</h2><a href="${href('view=plan')}">查看平面雪道图 ${arrow}</a></div>
  <div class="shots">
  ${visits.map(([image,name,note,length,params])=>`<a href="${href(params)}">
      <div class="image"><img src="${img(image)}" alt=""><span>${length}</span></div>
      <h3>${name} ${arrow}</h3><p>${note}</p></a>`).join('')}
  </div>
  <p class="hint">网页可拖动旋转，滚轮或双指缩放。空格暂停，按 H 隐藏控件。播放时间为一轮的模拟时长，使用浏览器的返回键回到此页。</p>
</section>
${cinema.length?`<section class="movies">
  <div class="section"><h2>一分钟看云顶</h2><span>无需运行三维场景</span></div>
  <div class="frames">
    ${cinema.map(([path,name,desc,still])=>`<figure>
      <video preload="none" controls playsinline poster="${img(still)}" src="${path}" aria-label="${name}"></video>
      <figcaption><div><h3>${name}</h3><p>${desc}</p></div><a href="${path}">打开影片 ${arrow}</a></figcaption>
    </figure>`).join('')}
  </div>
</section>`:''}
<section class="documents">
  <h2>随附资料</h2>
  <div class="sheets">${files.map(([path,name,label])=>`<a href="图册与资料/${path}"><strong>${name} ${arrow}</strong><span>${label}</span></a>`).join('')}</div>
</section>
<footer>
  <p>这是离线演示。解压并保留整个文件夹，使用支持 WebGL 2 的浏览器体验三维沙盘。无法打开时可看平面图或影片。</p>
  <p>山体依据公开高程制作，人物和吊具在远景默认放大，可在图层切回原比例。1G、6O 为推定走向，6K、6L 只展示已知连接段。竞技场地按赛时布局复原，夜场为模拟。实地情况请以雪场公告为准。</p>
  <p>线路与轮廓 © OpenStreetMap contributors，按 ODbL 1.0 提供。<a href="图册与资料/来源与许可.txt">查看来源与许可</a></p>
  <p lang="en">produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>
</footer>
</div>
</main>
</body></html>`
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'开始演示.html'),content)
console.log('Offline presentation menu with',visits.length,'journeys and',cinema.length,'films')

