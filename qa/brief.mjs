/** A print-ready, local, Chinese field guide built from the shipping catalogue. */
import {chromium} from 'playwright'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'

const atlas=JSON.parse(await readFile('public/resorts/yunding/atlas.json','utf8'))
const known=atlas.routes.filter(r=>r.level!=='park'&&r.source!=='practice')
assert.equal(known.length,32)
const fmt=d=>d.toLocaleString('en-US')
const link=(url,txt)=>`<a href="${url}">${txt}</a>`
const info=label=>link('https://www.chonglihuaxue.com/info.asp?id=239',label)
const official=label=>link('https://www.secretgardenresorts.com/cp/?lang=zh-cn',label)
const map=label=>link('https://www.openstreetmap.org/copyright',label)
const cop=label=>link('https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',label)
const events=label=>link('https://www.olympic.sk/sites/default/files/field_media_file/2021-12/Freestyle%20Skiing%26Snowboard-Team%20Leaders%27%20Guide.pdf#page=81',label)
const olympic=(n,label)=>link('https://www.olympedia.org/results/'+n,label)
const img=(key,alt,kind='shot')=>`<img src="plates/${key}.jpg" class="${kind}" alt="${alt}">`
const brand='<div class="brand"><img src="../public/mountain.svg" alt=""><span>iSkiing<em>.me</em></span></div>'
const pages=[]
function add(kind,section,title,lead,content,source){
  const num=String(pages.length+1).padStart(2,'0')
  pages.push(`<section class="page ${kind}">
    <header>${brand}<aside>微缩雪场图鉴　/　崇礼云顶 <span>${section}</span></aside></header>
    <h2>${title}</h2><p class="lead">${lead}</p>
    ${content}
    <footer><span>${source}</span><span>云顶滑雪公园<i></i><b>${num}</b> / 09</span></footer>
  </section>`)
}
const intro=`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>云顶滑雪公园 · 微缩雪场图鉴与项目说明</title>
<link href="brief.css" rel="stylesheet"></head><body>`
pages.push(`<section class="page cover">
  <header>${brand}<aside>微缩雪场图鉴　/　001</aside></header>
  ${img('cover','日光下的云顶立体沙盘','model')}
  <h1>云顶滑雪公园</h1>
  <p class="place">河北　·　张家口　·　崇礼</p>
  <div class="cover-tail">
    <div><strong>从山脚坐吊箱上山，沿曼陀罗滑回来。</strong>
    <p>互动沙盘、Blender 场景与部署说明　/　2026 年 12 月</p></div>
    <div class="scale">1 ∶ 1000<span>等比微缩</span></div>
  </div>
</section>`)
const questions=[
  ['怎样认出这座山？','从东侧山脚望向山脊，左边是 22 区，正面是 1 区，右边是 6 区。转动沙盘，用酒店和金花阁辨认方位。'],
  ['缩小一千倍指什么？','长、宽、高同比缩小。实地 1 公里在工程内是 1 米。打开原比例后，身高 1.7 米的人约为 1.7 毫米。'],
  ['雪道怎样对应实地？','按花名和编号定位，颜色和形状表示难度。查看剖面即可读出高差，推定走向和连接段有单独标记。'],
  ['山上怎样持续运转？','吊箱和吊椅沿索线循环，滑手沿地形刻滑。交汇的路线按时间错开。拖动进度后，其他人也同步移动。'],
  ['竞技场地有何不同？','U 型槽交替出壁，跳台有助滑、离台和落地。追逐分双板和单板两线，平行大回转能同时看两名选手。'],
  ['第一次来怎样看？','可以直接看自动展播，也可以旋转一整圈，点一条雪道跟滑，换到第一视角或乘索道回山顶。'],
  ['下一座山如何加入？','按雪场分开保存目录和模型。核对新雪场的坐标、难度图例和设施，完成建模与测试后再加入图鉴。'],
  ['怎样交付和上线？','浏览器在本机绘制三维场景，云端只需托管静态文件。先交付离线版、源工程和可回退的部署包。']
]
add('ice','总命题','怎样把一座真实雪场搬上桌面，让人看懂上山和下山的路？',
  '让去过的人认出熟悉的弯道，让初次来访的人能跟上一位滑手。首期以云顶为样本，分八项验收。',
  `<div class="replies">${questions.map(([q,a],i)=>`<article><b>0${i+1}</b><h3>${q}</h3><p>${a}</p></article>`).join('')}</div>`,
  '本期上线准备范围为一座雪场。日间、黄昏、夜场和运动过程均为模拟。')

add('','地形与分级','先认山，再选一条雪道',
  '打开「按难度着色」，点山上的编号即可查看路线。虚线表示推定走向。索引内还可打开正北朝上的平面图。',
  `<div class="map-layout">
    <figure>${img('map','按难度着色的云顶编号雪道与索道')}
      <div class="legend">
        <span><i class="dot easy"></i>初级 3</span><span><i class="dot intermediate"></i>中级 16</span>
        <span><i class="dot advanced"></i>高级 13</span><span><i class="dot park"></i>竞技场地 6</span><span>红线　索道</span>
      </div>
      <figcaption>颜色和形状沿用这份雪场图例的三个难度级别。竞技场地和大众道有重叠。<br>另有一条无编号的中级雪包练习坡「拉链蘑菇」，独立列在索引里。</figcaption>
    </figure>
    <div class="map-copy">
      <div class="nums"><div><strong>30 <small>条</small></strong>可对应地图线形</div><div><strong>2 <small>条</small></strong>走向按图推定</div></div>
      <h3 class="rule">为什么选 32 条？</h3>
      <p>${info('雪季参数表')}能逐条核对大众道。${official('雪场概况')}和${link('https://www.secretgardenresorts.com/gywm/?lang=zh-cn','官网介绍')}另有 41、45 条的统计，覆盖范围不同。没有足够依据另分专家级。</p>
      <h3>哪些地方需要复核？</h3>
      <p>1G 柳兰、6O 花苜蓿按图推定。6K、6L 是云顶与万龙之间的连接道，只画出地图有记录的部分。</p>
      <h3>比例和精度怎样区分？</h3>
      <p>主体约 3.51 × 2.87 米，雪面起伏约 48 厘米。公共高程约 30 米一个采样点。雪面、树林、外立面和局部设施经过建模处理。</p>
      <p class="note">远景默认放大人物和吊具。可以在「图层」中切为原比例，地形和雪道位置保持不变。</p>
    </div>
  </div>`,'地形由 '+cop('Copernicus GLO-30')+' 加工。线路与轮廓 © '+map('OpenStreetMap contributors')+'。详细声明见第 9 页。')


function roster(rows){
  return `<table class="runs"><thead><tr><th>编号</th><th>花名</th><th>资料 / m</th><th>模型 / m</th><th>标记</th></tr></thead><tbody>${rows.map(r=>{
    const check=Math.abs(r.modelLength-r.length)>.2*r.length
    const tag={shared:'含共用段',estimated:'推定',partial:'仅连接段'}[r.source]??(r.id==='6D'?'共用坡面':check?'复核区间':'')
    return `<tr><td><i class="dot ${r.level}"></i>${r.id}</td><td>${r.name}</td><td>${fmt(r.length)}</td>
      <td>${fmt(r.modelLength)}</td><td class="${check||r.source==='estimated'?'watch':''}">${tag}</td></tr>`
  }).join('')}</tbody></table>`
}
add('','雪道核对','32 条编号雪道，分别列出资料与模型长度',
  '资料长度取雪季参数表。模型长度沿三维中心线计算，共用路段和起终点的选择会改变结果。',
  `<div class="duo">${roster(known.slice(0,16))}${roster(known.slice(16))}</div>
  <p class="remarks">「复核区间」表示长度差超过 20% 的普通路线，建议先核对资料统计的起终点。1A 经过与 2A 共用的坡面，22A 包括下山的共用回程段。<br>
    6K、6L 只保留已知的连接段。绿色圆点、蓝色方块、黑色菱形分别代表初级、中级、高级。其他线路也存在复原误差。</p>`,
  '编号和参考长度见 '+info('2026–27 雪季参数表')+'。模型读数见交付的《雪道核对.csv》。')
const fields=[
  ['HP',19020142,'U 型场地','主段长 220 m，槽宽 22 m，壁高 7.2 m。单板选手在两侧槽壁间交替出槽。'],
  ['SS',19020092,'坡面障碍技巧','三段道具、三组跳台。长城造型的雪墙沿赛道展开，滑手在空中转体。'],
  ['AE',19020056,'空中技巧','四座跳台分 66° 与 71° 两组。运动员从 2 号台起跳，翻转两周后落在 37° 的坡上。'],
  ['MO',19020050,'雪上技巧','主段长 250 m，宽 19 m。选手在起伏的雪包间连续短转弯，经过两处跳台。'],
  ['SX',19020062,'障碍追逐','双板取北侧支线，'+olympic(19020790,'单板')+'取南侧支线。四人经过起伏弯道，回到共用下段。'],
  ['PGS',19020670,'平行大回转','两名单板选手同时入弯。红蓝两线各 28 道旗门、26 次转弯，模型长约 583 m。']
]
add('ice','竞技场地','同一座山，六种不同的滑行方式',
  '下图是网页跟拍画面。场地参照北京冬奥会赛时布局复原，点场地名称可查看赛事参数。',
  `<div class="sports">${fields.map(([id,url,name,desc])=>`<figure>${img(id,name+'跟拍画面')}
    <h3>${olympic(url,name)}<span>${id==='SX'?'SX / SBX':id}</span></h3><p>${desc}</p></figure>`).join('')}</div>`,
  '布局参考 '+events('冬奥会领队指南第 81 页')+'。雪墙参照 '+link('https://www.fis-ski.com/snowboard-park-and-pipe/news/2021-22/beijing-2022-slopestyle-course-revealed','FIS 场地介绍')+'。比赛区实际使用和开放情况以雪场公告为准。')

const lifts=atlas.lifts.filter(l=>l.id!=='T')
const cars=lifts.reduce((n,l)=>n+l.count,0)
const riders=atlas.routes.reduce((s,r)=>s+r.timing.start.length,0)
assert.equal(riders,199)
assert.equal(cars,318)
function stats(items){
  return `<div class="nums">${items.map(([n,unit,name])=>`<div><strong>${n} <small>${unit}</small></strong>${name}</div>`).join('')}</div>`
}
add('','上山与下山','坐 1 号吊箱上山，再跟滑手下山',
  '「雪场图鉴」中选择「上山再滑一圈」。沿 1 号索道上山，切到 1A 曼陀罗滑下，约 9 分 50 秒后回到山脚。',
  `<div class="lifts">
    <div>${img('ride','黄昏时的 1 号混合索道和云顶大酒店')}
      ${stats([[riders,'人','循环滑行'],[cars,'个','主索道吊具'],['16','把','训练吊椅']])}
      <p class="note">1 号线有 41 个吊箱和 41 把吊椅，可原位切换乘坐视角。模型上行约 1,874 m，速度 4.8 m/s。上山约 6 分 30 秒，下滑约 3 分 20 秒。到站自动切镜。</p>
    </div>
    <div><h3>五条主索道</h3><table>
      <thead><tr><th>编号</th><th>吊具形式</th><th>资料长度 / m</th><th>数量</th></tr></thead>
      <tbody>${lifts.map(l=>`<tr><td>${l.id}</td><td>${l.type==='mixed'?'6 人混合式':l.seats+' 人'+(l.type==='chair'?'开放吊椅':'防风罩吊椅')}</td><td>${fmt(l.length)}</td><td>${l.count}</td></tr>`).join('')}</tbody>
    </table>
    <p>另有一条训练短线和三条魔毯。吊具沿闭合的上下行索线运行。塔位、弧垂、站内转弯和速度为模型设定。</p>
    <h3 class="rule">滑手怎样避开彼此？</h3>
    <p>在实际网页网格上取样滑行轨迹，为交叉和共用的路段安排不同出发时间。拖动一名滑手的进度时，其他人也跟着调时，保留相对间隔。</p>
    <p>双板留下两道雪痕，单板留下一道宽痕。转弯和着陆时能看到扬雪。</p>
    </div>
  </div>`,
  '1、5、6 号长度取 '+official('云顶官网')+'。3、22 号长度及五线吊具数量取 '+info('雪季参数表')+'。详细数值见《索道核对.csv》。')


add('ice','网页操作','用手转动沙盘，或让镜头自己走',
  '在「雪道索引」筛选后点「连播」，可按顺序看完全程。下图依次为曼陀罗的详情、滑手视角及手机跟拍。',
  `<div class="guide"><div class="views">
    ${img('detail','曼陀罗的线路定位和海拔剖面')}
    ${img('eye','沿曼陀罗滑行的第一视角')}
  </div>
  ${img('phone','手机竖屏跟滑百里香','phone')}
  <section>
    <h3>01　旋转和缩放</h3>
    <p>拖动旋转 360°，滚轮或双指缩放。按住 Shift 拖动、右键拖动或双指平移。「全景」回到整座山。</p>
    <h3>02　跟滑和乘缆车</h3>
    <p>搜 1A，点「跟随滑手」。可切换第一视角，按 M 开关位置图。网页版的链接按钮可复制跟拍进度。</p>
    <h3>03　交给自动镜头</h3>
    <p>「巡游」自动走完 8 段，约 1 分 43 秒。从首页点「自动展播」，18 个镜头循环约 3 分 22 秒。轻点画面或按 Esc 退出展播。</p>
    <h3>04　改光线或比例</h3>
    <p>右上角可选白昼、黄昏、夜场和飘雪。右侧「图层」可调地标、难度着色和原比例开关。</p>
  </section></div>
  <div class="key-strip"><span><kbd>空格</kbd>暂停或继续</span><span><kbd>方向键</kbd>旋转</span>
    <span><kbd>＋ / −</kbd>缩放</span><span><kbd>H</kbd>隐藏控件</span>
    <span><kbd>Home</kbd>复位</span><span><kbd>Esc</kbd>退出当前视图</span></div>`,
  '若设备启用了减少动态效果，打开后可按播放键。运行需要支持 WebGL 2 的浏览器。')

add('','Blender 工程','打开源工程，直接跳到腾空的一帧',
  'Yunding-1000.blend 内有自由查看和 60 秒展播两个场景。请选择「云顶展播 · 60 秒」，进入相机视图后播放。',
  `<div class="reel">
    <div>${img('studio','Blender Cycles 渲染的云顶全景','wide shot')}
      <div class="frames">${img('jump','第 845 帧空中翻转')+img('boards','第 1257 帧单板追逐')}</div>
      <figcaption>Blender Cycles 直接渲染。上方为全景，下方是空中技巧和单板追逐。</figcaption>
    </div>
    <div>
      <h3>从 24 帧每秒的时间轴选镜头</h3>
      <p>第 1 至 1,440 帧，11 个切镜点。下面的帧号可直接输入时间轴。按 F12 可渲染当前画面。</p>
      <table><thead><tr><th>镜头</th><th>观察内容</th><th>帧号</th></tr></thead><tbody>
        <tr><td>L1 / 1A</td><td>吊箱 / 林间滑行</td><td>120 / 205</td></tr>
        <tr><td>HP / PGS</td><td>出槽 / 过旗门</td><td>349 / 432</td></tr>
        <tr><td>SS / AE</td><td>跳台 / 空翻</td><td>614 / 845</td></tr>
        <tr><td>SX / MO</td><td>双板追逐 / 雪包</td><td>991 / 1,211</td></tr>
        <tr><td>SBX</td><td>单板追逐弯道</td><td>1,257</td></tr>
      </tbody></table>
      <h3 class="rule">想改一条道或一个动作？</h3>
      <p>回到自由查看场景。集合 01 是连续雪面，06 放滑手与吊具，06a 是可见性默认关闭的 40 条中心线，07a 是 9 台跟拍相机。两场景共享对象，建议先另存一份。</p>
    </div>
  </div>`,'工程随附《Blender 使用说明》，包含原型库、几何节点、路径约束、动作编辑和重新构建方法。')

add('ice last','验收与上线','在本机验收，选定服务器后发布',
  '本期交付包含本地网页、可编辑的 Blender 工程、源码和两种部署包。公网主机和域名解析尚未更改。',
  `<div class="last-content">
    <div>
      ${img('dark','云顶夜场模拟，坡面上可见灯光走廊')}
      <h3 class="status">目前验证到哪一步？</h3>
      <p class="action">Chrome、WebKit 和 Firefox 已验证本地加载与离线打开。检查覆盖 45 个可选项目、三种自动播放、摄像机视线和滑手间距。上线前还要在目标机器验证证书和公网访问。</p>
    </div>
    <div>
      <article><h3><span>01</span>本机体验</h3><p>双击「云顶滑雪公园.html」即可使用离线版。想快速了解全貌，可看「云顶一分钟.mp4」。静态文件随包提供，浏览时不需要连接模型服务。</p></article>
      <article><h3><span>02</span>腾讯云部署</h3><p>选定服务器后，核对现有站点、端口和证书，独立暂存并验证新站。腾讯云包带校验清单、Nginx 配置和版本回退工具。静态包适合已有的托管环境。</p></article>
      <article><h3><span>03</span>域名与下一座山</h3><p>准备好目标地址后，通过阿里云控制台配置 www，验证 HTTPS 和动画加载。后续雪场独立整理资料、建模、验收，再加入同一套图鉴。</p></article>
    </div>
  </div>
  <div class="sources rule"><p>地图和线路 © ${map('OpenStreetMap contributors')}，以 ODbL 1.0 提供。高程来自 ${cop('Copernicus DEM GLO-30')}。完整来源和限制见《数据与来源》。</p>
  <p lang="en">produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p></div>`,
  'www.iskiing.me<i></i>独立微缩展示项目。请以雪场公告为准，不可用于实地导航。')

const file=resolve('docs/云顶项目说明.html')
const dest=resolve('output/pdf/云顶微缩雪场项目说明.pdf')
await mkdir('output/pdf',{recursive:true})
await writeFile(file,intro+pages.join('\n')+'</body></html>\n')
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
  const p=await browser.newPage({viewport:{width:1120,height:792},locale:'zh-CN'})
  await p.emulateMedia({media:'print'})
  await p.goto(pathToFileURL(file).href)
  await p.evaluate(()=>document.fonts.ready)
  const stats=await p.evaluate(()=>{
    const bottom=el=>el.getBoundingClientRect().bottom
    const structure=Array.from(document.querySelectorAll('.page'),p=>{
      const end=p.querySelector('.sources,footer')
      const head=Array.from(p.children).filter(e=>!e.matches('.sources,footer'))
      const gap=(end||p).getBoundingClientRect().top-Math.max(...head.map(bottom))
      return {gap:end?Math.round(gap):0,extra:p.scrollWidth-1120}
    })
    return {structure,broken:Array.from(document.images).filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src)}
  })
  console.log(stats)
  assert.equal(stats.structure.length,9)
  assert.deepEqual(stats.broken,[])
  await p.pdf({path:dest,preferCSSPageSize:true,printBackground:true,tagged:true,outline:true})
  assert(stats.structure.slice(1).every(x=>x.extra===0&&x.gap>=6),'Adjust print layout')
}finally{await browser.close()}
