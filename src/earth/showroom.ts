import completed from '../data/completed.json'
import { versioned } from '../loading'
import { cinemaSound } from '../account'
import { gearNames, trickScores } from '../ride/types'
import { fmt } from './geo'
import { icon } from './symbols'
import { scenes, skills, start } from './trials'
import type { Surface } from './panel'

export function trials({el,portal:p}:Surface){
  let showSkills=p.settings.get('part')==='skills'
  function update(){
    const list=showSkills?skills:scenes
    el.innerHTML=`<div class="p-tabs p-switch">
      <button data-tab="scenes" aria-pressed="${!showSkills}">雪境 ${scenes.length}</button>
      <button data-tab="skills" aria-pressed="${showSkills}">技巧 ${skills.length}</button>
    </div><div class="p-grid ${showSkills?'skills':'scenes'}">${list.map((t,i)=>`
      <a class="p-preview" href="${start(t)}">
        <img alt="" src="${versioned('/trials/'+(showSkills?'skill':'scene')+(i+1)+'.webp')}" width="512" height="${showSkills?287:369}" loading="lazy" decoding="async">
        <div class="p-figcaption">
          ${showSkills?`<small>${t.caption}</small><b>${t.label}</b><span>观看示范</span>`:
            `<b>${t.label}</b><span>${t.caption} · ${gearNames[t.gear]}</span>`}
        </div><i>${icon('play',15)}</i></a>`).join('')}
    </div><p class="p-note p-footnote">进入后会自动滑行。转向或加减速，随时接手。按 B 或点装备可切换单双板。</p>`
    el.scrollTop=0
  }
  el.onclick=e=>{
    const b=(e.target as Element).closest('button')
    if(!b?.dataset.tab||showSkills===(b.dataset.tab==='skills'))return
    showSkills=b.dataset.tab==='skills'
    update()
    el.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus({preventScroll:true})
    const url=new URL(location.href)
    if(showSkills)url.searchParams.set('part','skills')
    else url.searchParams.delete('part')
    history.replaceState(history.state,'',url)
  }
  update()
}

export function cinema(panel:Surface){
  const {el}=panel
  const films=[
    ['descent','云顶一分钟','从缆车到雪道，用六十秒看一座山。','?view=show&paused=0'],
    ['miniature','雪山微缩剧场','从空中俯瞰密苑云顶，沿山脊寻找滑手。','?view=resort&resort=yunding']
  ]
  el.innerHTML=`<div class="p-content p-film">${films.map(([file,title,caption,link])=>`
    <section>
      <video aria-label="${title}，模拟雪场短片" playsinline webkit-playsinline x5-playsinline controls
        preload="none" poster="${versioned('/films/'+file+'.jpg')}" src="${versioned('/films/'+file+'.mp4')}"></video>
      <div class="p-run"><span><b>${title}</b><small>${caption}</small></span><a class="p-line" href="${link}">进入场景 ${icon('external',16)}</a></div>
    </section>`).join('')}
    <p class="p-note">两部短片均取景于「爱滑雪么」的三维雪场。按播放键后才载入影片，也可以直接进入互动场景。</p></div>`
  const videos=[...el.querySelectorAll('video')]
  function sound(){if(!panel.closed)cinemaSound(videos.some(v=>!v.paused))}
  for(const player of videos){
    player.onplay=()=>{
      for(const other of videos)if(other!==player)other.pause()
      sound()
    }
    player.onpause=player.onended=sound
    player.onerror=()=>{
      const link=document.createElement('a')
      link.href=player.src
      link.className='p-line'
      link.textContent='在浏览器打开短片'
      player.replaceWith(link)
      sound()
    }
  }
  panel.onExit(()=>{
    for(const player of videos){
      player.onplay=player.onpause=player.onended=player.onerror=null
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
    cinemaSound(false)
  })
}

const commands=[
  ['方向键 或 WASD','转向、加速、刹车'],['空格','按滑行姿态腾空'],['G / X / F','抓板、转体、后空翻'],
  ['Q / E','预选左、右岔路'],['J / R','查看出口、选择起点'],['B / T','切换单双板、选择动作'],
  ['C / V / 1–7','轮换视角、镜头菜单、直接选择'],['P 或 K','切换巡航'],['Z','回看最近 6 秒'],
  ['M / H','切换玩法、显隐仪表'],['N / L','环境声、缆车速度'],['Enter / Esc','出发、暂停']
]
export function guide({el,portal:p}:Surface){
  el.innerHTML=`<article class="p-reading">
    <nav class="p-tabs">${[['earth','选雪场'],['ride','滑行'],['keys','键盘'],['data','资料']].map(([k,v])=>
      `<button data-head="${k}">${v}</button>`).join('')}</nav>
    <h3 id="guide-earth">从地球出发</h3>
    <p>拖动地球，点亮一枚地标，再点场名进入三维雪场。用「换一站」优先去尚未打卡的地方。想找特定雪场，可以点搜索，或按 / 打开目录。</p>
    <p>「探索地图」进入正北朝上的全球图。拖动平移，用两指或滚轮缩放。数字代表附近的雪场数量。轻点聚合标记放大，点雪场查看线路。交通面板里的方位与直线距离按坐标计算，有道路数据的组合另列估算路程。地图不提供实时路况。</p>
    <h3>可玩雪场</h3>
    <p>点首页的雪场数打开完整名单，按地区、难度、灯光或高差选站。点「连播」每站看六个镜头，点单场封面循环看完整的 18 个镜头。可搜索当地原名。</p>
    <p>「环游」会反复上山再滑下。点「连滑」自动跟随推荐路线，点「刻滑」跟随单板女生下山。转向、加速或刹车都能接管。「地图名录」还列出了尚未完成的场区。</p>
    <p>新西兰精选包含 24 座雪场和 6 处独立模拟的直升机滑雪区。三座缺少公开雪道轨迹的雪场按山体模拟雪线。模拟场景在搜索里单列，不计入全球地图统计。</p>
    <h3>全山连滑</h3>
    <p>打开三维地图，拖动旋转，双指或按住 Shift 拖动平移。选雪道看坡面和起点，选索道看上山线路。在崇礼可浏览万龙和密苑云顶两座雪场，查看联滑口及周边设施。</p>
    <p>按难度和起点选一条推荐路线，或从任意雪道开始。提前选路，或在岔口持续转向。到站后选择缆车继续上山。换乘和连接段由程序按轨迹推算，实际通行以雪场为准。</p>
    <h3 id="guide-ride">亲手滑一趟</h3>
    <p>手机上用左手控制方向，右手点加速、刹车和腾空。电脑上用方向键。进入巡航后，转弯、加速或刹车都可以接管。点装备切换单板和双板，位置和进度保留。</p>
    <p>滑行中点腾空尝试抓板，边转向边起跳可转体，加速起跳可后空翻。三种动作分别计 ${trickScores.grab}、${trickScores.spin}、${trickScores.flip} 分。打开「精选试滑」可看两种雪板的六组动作示范。</p>
    <h3>旗门冲刺与巡游</h3>
    <p>旗门赛共 8 门，滑过 4、6、8 门分别得铜牌、银牌、金牌。穿过成对旗杆的中间，连续命中会有额外分数。标准赛程为 500 米，短道自动分圈。</p>
    <p>在巡游的 14 站滑完一条完整雪道，或跑完一场旗门赛，各可得到一枚当地雪印。从中间开滑会累计里程。雪服颜色、收藏和成绩保存在本机的当前浏览器。</p>
    <h3 id="guide-keys">键盘操作</h3>
    <dl>${commands.map(([k,desc])=>`<div><dt>${k}</dt><dd>${desc}</dd></div>`).join('')}</dl>
    <h3 id="guide-data">资料与说明</h3>
    <p>网站根据网络出口所在地区自动匹配语言。未能匹配时，优先使用浏览器支持的界面语言。手动选择会保存在这台设备上，选择「自动匹配」可恢复自动选择。使用代理或漫游时，匹配结果可能不同。</p>
    <p>首页统计 ${completed.date} 快照中已完成的 ${fmt(completed.total)} 座独立雪场。每座都能看展播、自动上下山、连滑和单板刻滑，也有独立雪道图。合图、缺少公开雪道轨迹的模拟场景和仅供浏览的地图记录另列。</p>
    <p>全球地图保留 OpenSkiMap 的场区资料，包含联滑区、子场区和不完整记录。分区可能共享线路，不能直接相加。</p>
    <p>地球采用 NASA 历史影像，昼夜、云层和天气为模拟。部分雪场使用高程网格，其余雪面由线路和高度插值。远山、林木、建筑、滑手和雪道宽度均为模拟，缺失名称、位置及难度会单独标示。</p>
    <p>仅供游戏和浏览。请勿用于现场导航或判断雪道、缆车、店铺是否开放。</p>
    <div class="p-sources">
      <a href="/global/credits.html">© OpenStreetMap 贡献者 · OpenSkiMap 数据、授权与下载 ${icon('external',15)}</a>
      <a href="/planet/credits.txt">NASA 地球与夜光影像 ${icon('external',15)}</a>
      <a href="/credits.txt">云顶模型与软件许可 ${icon('external',15)}</a>
    </div>
    <a class="p-main" href="${p.launch()}">${icon('play',16)}去滑一趟</a>
  </article>`
  function jump(key:string){
    const anchor=[...el.querySelectorAll('h3')].find(h=>h.id==='guide-'+key)
    if(anchor)el.scrollTop=anchor.offsetTop-el.querySelector('nav')!.offsetHeight-12
    for(const b of el.querySelectorAll<HTMLButtonElement>('nav button'))b.setAttribute('aria-pressed',String(b.dataset.head===key))
  }
  el.onclick=e=>{
    const b=(e.target as Element).closest('button')
    if(b?.dataset.head)jump(b.dataset.head)
  }
  jump(p.settings.get('part')||'earth')
}
