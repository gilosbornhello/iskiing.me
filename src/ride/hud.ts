import { emblem } from '../brand'
import { isLift, itemLevel, levels } from '../data/resorts'
import { clamp } from '../scene/field'
import type { Cue } from './dynamics'
import { MiniMap } from './minimap'
import { practiceLine, techniques } from './technique'
import { gearNames, trickNames } from './types'
import { art, button, clock, pad, safe, short, text, titleOf, type Display } from './ui'

const hold=(action:string,caption:string,glyph:'fast'|'slow'|'jump')=>
  '<button type="button" data-hold="'+action+'" aria-label="'+caption+'">'+art(glyph,action==='jump'?28:22)+'<span>'+caption+'</span></button>'
const keys=(chars:string,label:string)=>'<span>'+chars.split(' ').map(c=>'<kbd>'+c+'</kbd>').join('')+label+'</span>'

function scaffold() {
  return `
    <h1 class="sr">爱滑雪么 · 滑雪模拟</h1>
    <div class="rd-play">
      <div class="rd-title rd-glass">
        ${button('back','返回雪场','return')}
        <button type="button" data-do="trail" class="rd-route">
          <span class="rd-mark" aria-hidden="true"></span>
          <span><b id="rd-route"></b><small id="rd-meta"></small></span>
          ${art('down',15)}
        </button>
      </div>
      <div class="rd-tools rd-glass">
        ${button('gear','雪板与雪服（B 换板）','skis','双板')}
        ${button('cycle','切换镜头（C）','cam','跟滑')}
        ${button('sound','开启声音','mute')}
        ${button('pause','暂停与设置（Esc）','pause')}
      </div>
      <section class="rd-gauge rd-glass" aria-label="速度和海拔">
        <div class="rd-speed"><b id="rd-speed">0</b><small>km/h</small></div>
        <div class="rd-arc"><i></i></div>
        <div class="rd-alt">${art('mountain',14)}<span id="rd-alt"></span><i></i><span id="rd-slope"></span></div>
        <div class="rd-distance"><span id="rd-length"></span><span id="rd-timer"></span></div>
      </section>
      <div class="rd-actions rd-glass">
        ${button('clean','隐藏操作界面（H）','scan')}
        ${button('cruise','自动巡航（P）','compass','巡航')}
        ${button('trick','选择动作（T）','spark','动作')}
        ${button('replay','回放最近六秒（Z）','replay','回放')}
        ${button('help','操作说明','help')}
      </div>
      <button type="button" data-do="trail" class="rd-overview rd-glass" title="查看路线和岔路">
        <canvas id="rd-map" aria-hidden="true"></canvas>
        <span><small id="rd-leg">剩余</small><b id="rd-left"></b></span>
        <i id="rd-fill"></i>
      </button>
      <div class="rd-next" hidden></div>
      <div class="rd-timing rd-glass" hidden>
        <div><span class="rd-race-title">${art('flag',16)}旗门</span><b id="rd-hits"></b>
          <span id="rd-score"></span><span id="rd-combo"></span></div>
        <div id="rd-dots">${'<i></i>'.repeat(8)}</div>
        <small id="rd-ghost" hidden></small>
      </div>
      <div class="rd-aim" hidden>
        <span class="rd-aim-icon">${art('up',17)}</span><b id="rd-aim"></b>
        <span class="rd-course" role="img" aria-label="旗门位置" hidden>
          <i id="rd-aperture"></i><i id="rd-line"></i>
        </span>
      </div>
      <div class="rd-stance" hidden></div>
      <div class="rd-tip" hidden></div>
      <div class="rd-joy">
        <button type="button" data-hold="stick" aria-label="滑动摇杆转向，上推加速，下拉刹车">
          <span class="rd-cross">${art('fast')}${art('right')}${art('slow')}${art('left')}</span>
          <span class="rd-knob"><svg viewBox="0 0 64 58" aria-hidden="true">${emblem()}</svg></span>
        </button>
      </div>
      <div class="rd-thumbs">
        ${hold('push','加速','fast')}${hold('brake','刹车','slow')}${hold('jump','腾空','jump')}
      </div>
      <div class="rd-keyboard rd-glass">
        ${keys('A D','转向')}${keys('W','加速')}${keys('S','刹车')}${keys('Space','腾空')}
      </div>
      <div class="rd-start">
        <button type="button" data-do="start" class="rd-primary">${art('play',18)}<span id="rd-start"></span></button>
        <small id="rd-start-hint"></small>
      </div>
      <div class="rd-lift rd-glass" hidden>
        ${button('rate','切换上山倍速（L）','rate','×4')}
        ${button('seat','换乘吊椅','swap','换吊椅')}
        ${button('skip','直接到上站','skip','到上站')}
      </div>
    </div>
    <section class="rd-video" aria-label="即时回放">
      <div class="rd-playback rd-glass">
        <span class="rd-replay-label"><i></i>回放</span>
        ${button('play-replay','暂停回放','pause')}
        <input type="range" min="0" max="1000" value="0" data-replay aria-label="回放进度"/>
        <span id="rd-video-clock"></span>
        ${button('play-rate','调节慢放速度','rate','0.65×')}
        ${button('cycle','切换回放镜头（C）','cam')}
        ${button('stop-replay','结束回放（Z）','close')}
      </div>
    </section>
    <div class="rd-flash" hidden></div>
    <dialog id="rd-dialog" aria-labelledby="rd-heading"></dialog>`
}

export class Hud {
  readonly root=document.createElement('section')
  readonly dialog:HTMLDialogElement
  private readonly refs=new Map<string,HTMLElement>()
  private readonly map:MiniMap
  private readonly buttons=new Map<string,HTMLButtonElement>()
  private readonly dots:HTMLElement[]
  private readonly live=document.getElementById('announce')
  private stamp=''
  private branch=''
  private last=0
  private flash=0
  private busy=0
  private startNote=''
  constructor(parent:HTMLElement) {
    const root=this.root
    root.id='ride'
    root.setAttribute('aria-label','滑雪控制台')
    root.innerHTML=scaffold()
    parent.replaceChildren(root)
    for (const el of root.querySelectorAll<HTMLElement>('[id]')) this.refs.set(el.id.slice(3),el)
    for (const el of root.querySelectorAll<HTMLElement>('[class]')) {
      if (el.classList[0]?.startsWith('rd-')) this.refs.set('.'+el.classList[0].slice(3),el)
    }
    for (const b of root.querySelectorAll<HTMLButtonElement>('.rd-play [data-do]')) {
      if (!this.buttons.has(b.dataset.do!)) this.buttons.set(b.dataset.do!,b)
    }
    this.dialog=root.querySelector('dialog')!
    this.map=new MiniMap(root.querySelector('#rd-map')!)
    this.dots=[...root.querySelectorAll<HTMLElement>('#rd-dots i')]
  }

  private el(name:string) { return this.refs.get(name)! }
  private btn(name:string) { return this.buttons.get(name)! }
  private hide(name:string,hidden:boolean) {
    const e=this.el('.'+name)
    if (e.hidden!==hidden) e.hidden=hidden
  }
  private write(name:string,value:string) { text(this.el(name),value) }
  private badge(id:string,icon:'board'|'skis'|'audio'|'mute'|'play'|'pause',label:string,caption='') {
    const b=this.btn(id)
    b.innerHTML=art(icon)+(caption?'<span>'+caption+'</span>':'')
    b.setAttribute('aria-label',label)
    b.title=label
  }

  cue(message:string,kind:Cue|'info'='info',points=0) {
    const box=this.el('.flash')
    const now=performance.now()
    if (this.busy>now && kind==='edge') return
    const important=kind==='centre'||kind==='hit'||kind==='land'||kind==='fall'
    if (important) this.busy=now+650
    if (this.live) this.live.textContent=message+(points>0?'，加 '+points+' 分':'')
    const glyph=kind==='hit'||kind==='centre'?'flag':kind==='edge'||kind==='fall'?'info':
      kind==='miss'?'close':kind==='land'?'spark':kind==='lift'?'cable':kind==='fork'?'paths':
      kind==='jump'?'jump':'check'
    box.innerHTML=art(glyph,17)+'<b>'+safe(message)+'</b>'+(points?'<strong>+'+points+'</strong>':'')
    box.dataset.cue=kind
    box.hidden=false
    clearTimeout(this.flash)
    this.flash=window.setTimeout(()=>box.hidden=true,kind==='jump'?580:important?1150:1950)
  }

  note(message:string) { this.startNote=message; this.stamp='' }
  invalidate() {
    this.stamp=this.branch=''
    this.last=-1e6
    this.busy=0
    clearTimeout(this.flash)
    this.hide('flash',true)
  }

  private sync(d:Display) {
    const {session:s,lens,phase}=d, root=this.root
    const {gear,cruise}=s.options
    const stamp=[s.guide.key,gear,s.mode,phase,lens.name,cruise,s.options.skill,d.arrows,d.sound.enabled,d.clean,d.menu,d.trick,
      !!s.lift?.cabin,s.liftRate,s.guide.index,d.replay.available,d.replay.speed,d.replay.playing].join('/')
    if (this.stamp===stamp) return
    this.stamp=stamp
    root.dataset.phase=phase
    root.dataset.mode=s.mode
    root.dataset.lift=String(!!s.lift)
    root.dataset.clean=String(d.clean && !d.menu)
    root.dataset.menu=d.menu
    document.body.dataset.view=s.mode
    const race=s.mode==='race'
    const item=s.item, level=itemLevel(item)
    root.dataset.level=level
    this.write('route',titleOf(item))
    const course=s.skier?.race
    this.write('meta',course?(course.distance<500?'短道':'挑战')+' · 8 门':
      levels[level].title+'  ·  '+short(s.guide.length))
    this.write('leg',s.guide.count?(s.guide.index+1)+' / '+s.guide.count+' 段':'剩余')
    this.badge('gear',gear,'雪板与雪服，当前'+gearNames[gear]+'（B 换板）',gearNames[gear])
    this.badge('sound',d.sound.enabled?'audio':'mute',d.sound.enabled?'关闭声音':'开启声音')
    this.btn('sound').setAttribute('aria-pressed',String(d.sound.enabled))
    this.btn('cycle').querySelector('span')!.textContent=lens.name
    this.btn('cycle').title='切换镜头（C） · 机位列表（V）'
    this.btn('cycle').setAttribute('aria-label','切换镜头，当前'+lens.name)
    this.btn('cruise').hidden=race
    this.btn('cruise').setAttribute('aria-pressed',String(cruise))
    this.btn('cruise').setAttribute('aria-label',cruise?'接管滑行（P）':'自动巡航（P）')
    this.btn('cruise').querySelector('span')!.textContent=cruise?'接管':'巡航'
    this.btn('trick').hidden=!!s.lift
    this.btn('replay').hidden=!!s.lift
    this.btn('replay').disabled=!d.replay.available
    this.btn('rate').querySelector('span')!.textContent='×'+s.liftRate
    this.btn('rate').setAttribute('aria-label','×'+s.liftRate+'，切换上山倍速（L）')
    const seat=this.btn('seat')
    seat.hidden=s.lift?.lift.type!=='mixed'
    if (!seat.hidden) {
      const label=s.lift?.cabin?'换吊椅':'换吊箱'
      seat.querySelector('span')!.textContent=label
      seat.setAttribute('aria-label',label)
    }
    this.hide('timing',!race)
    this.hide('lift',!s.lift || phase==='ready')
    this.hide('start',phase!=='ready')
    this.hide('video',phase!=='replay')
    this.hide('play',phase==='replay'||phase==='finished')
    this.write('start',s.lift?(s.lift.lift.flight?'模拟起飞':s.lift.lift.surface?'地面上山':'乘缆车'):race?'开始挑战':'开始滑行')
    this.write('start-hint',this.startNote || (s.lift?(s.lift.lift.flight?'沿模拟航线飞往雪线起点':s.lift.lift.surface?'沿地面提升线上山，抵达后继续滑行':'沿索道上山，抵达后继续滑行'):race?
      '4 门铜 · 6 银 · 8 金':s.guide.count?'沿计划联滑 '+s.guide.count+' 段':'滑动转向，按住加速'))
    const video=this.el('.video')
    const play=video.querySelector<HTMLButtonElement>('[data-do="play-replay"]')!
    play.innerHTML=art(d.replay.playing?'pause':'play')
    play.setAttribute('aria-label',d.replay.playing?'暂停回放':'播放回放')
    play.title=play.getAttribute('aria-label')!
    video.querySelector('[data-do="play-rate"] span')!.textContent=d.replay.speed+'×'
    video.querySelector('[data-do="play-rate"]')!.setAttribute('aria-label',d.replay.speed+'×，调节回放速度')
    const stance=this.el('.stance')
    const practice=!cruise && s.options.skill && d.arrows && !s.skier?.pipe
    stance.hidden=!!s.lift || (!cruise && !practice && d.trick==='auto')
    const lesson=s.options.skill?techniques[s.options.skill].title+'<span class="rd-demo"> · 示范</span>':'自动巡航'
    if (!stance.hidden) stance.innerHTML=practice?art('paths',15)+'<span></span>':
      art(cruise?'compass':'spark',15)+(cruise?lesson:safe(trickNames[d.trick]))
  }

  private junction(display:Display) {
    const s=display.session
    const g=s.guide, next=this.el('.next')
    if (s.mode==='race') { next.hidden=true; return }
    const exits=g.nearby
    const first=exits[0]
    if (!first) { this.branch=''; next.hidden=true; return }
    next.hidden=false
    const stamp=[g.key,...exits.map(e=>g.value(e)),g.pending&&g.value(g.pending),g.stay,!!g.leg].join('/')
    if (stamp!==this.branch) {
      this.branch=stamp
      const active=g.pending
      const base=!s.lift && first.at<.999 && !g.leg
      const group=exits.slice(0,base?1:2)
      if (active && exits.includes(active) && !group.includes(active)) group[0]=active
      let options=base?button('stay','继续沿当前雪道滑行','up','直行','',active?'':'is-chosen'):''
      for (const e of group) {
        const item=g.net.items.get(e.to)!
        const chosen=active===e || !base && g.suggestion===e
        const icon=isLift(item)?'cable':e.turn<-.09?'nw':e.turn>.09?'ne':'up'
        const name=titleOf(item)
        options+=button('choose','选择 '+name,icon,name,g.value(e),chosen?'is-chosen':'')
      }
      next.innerHTML='<div class="rd-glass"><button type="button" data-do="trail" class="rd-dir"><b></b><small>'+
        (g.leg?'联滑':'岔路')+'</small></button>'+options+'</div>'
    }
    const metres=Math.max(0,Math.round(g.distance(first)))
    text(next.querySelector<HTMLElement>('.rd-dir b')!,metres+' m')
  }

  draw(display:Display,now:number,immediate=false) {
    this.sync(display)
    if (!immediate && now-this.last<44) return
    this.last=now
    const s=display.session
    const skier=s.skier, race=skier?.race, lift=s.lift, replay=display.replay
    if (display.phase==='replay') {
      this.write('video-clock',replay.elapsed.toFixed(1)+' / '+replay.duration.toFixed(1)+' s')
      const slider=this.el('.video').querySelector('input')!
      if (!slider.matches(':active')) slider.value=String(Math.round(replay.progress*1000))
      return
    }
    if (display.clean || display.phase==='finished') return
    const kph=Math.round(s.speed*3.6)
    this.write('speed',String(kph))
    this.el('.arc').style.setProperty('--rd-speed',String(clamp(kph/(lift?24:100))))
    this.write('alt',Math.round(s.height).toLocaleString('en-US')+' m')
    const incline=skier?Math.round(Math.atan(skier.grade)*180/Math.PI):0
    this.write('slope',lift?(lift.lift.flight?'飞行':'上行'):incline+'°')
    this.write('length',short(s.distance))
    this.write('timer',clock(s.time,!!race))
    this.write('left',short(s.left))
    this.el('fill').style.transform='scaleX('+clamp(s.progress)+')'
    this.map.draw(s,now)
    this.junction(display)
    if (s.options.skill && !s.options.cruise && display.arrows && skier && !skier.pipe) {
      const offset=practiceLine(s.options.skill,skier.trail,skier.start,skier.d)-skier.x
      const note=this.el('.stance').querySelector('span')
      if (note) text(note,Math.abs(offset)<.75?'跟线中':(offset>0?'向右 ':'向左 ')+Math.abs(offset).toFixed(1)+' m')
    }
    this.hide('aim',!race || !skier)
    if (race && skier) {
      this.write('hits',pad(race.hits)+' / 08')
      const route=(race.laps>1?race.laps+' 圈 · ':'')+Math.round(race.distance)+' m'
      this.write('score',display.phase==='ready'?route:skier.score+' 分')
      if (race.laps>1) this.write('leg',(skier.lap+1)+' / '+race.laps+' 圈')
      this.write('combo',race.combo>1?'×'+race.combo+' 连击':'')
      this.dots.forEach((el,i)=>{
        const mark=i===race.index?'next':race.gates[i].mark
        if (el.dataset.mark!==mark) el.dataset.mark=mark
      })
      const ghost=this.el('ghost')
      ghost.hidden=!display.echo.best || !display.echo.enabled
      if (!ghost.hidden) this.write('ghost','最佳影子 '+(display.echo.delta>0?'+':'')+display.echo.delta.toFixed(1)+' s')
      const gate=race.next
      const value=gate?gate.s-skier.s:s.left
      this.write('aim',(gate?'第 '+(race.index+1)+' 门':'终点')+' · '+short(value))
      const offset=gate?(gate.x-skier.x):0
      const angle=gate && Math.abs(offset)>gate.half*.52?Math.sign(offset)*53:0
      this.el('.aim-icon').style.transform='rotate('+angle+'deg)'
      this.hide('course',!gate)
      if (gate) {
        const rail=this.el('.course')
        const width=Math.max(skier.trail.width,skier.trail.room(skier.d),Math.abs(gate.x)+gate.half)
        const span=gate.half/width
        const pos=(x:number)=>100*clamp(.5+x/(width*2))+'%'
        this.el('aperture').style.width=span*100+'%'
        this.el('aperture').style.left=pos(gate.x)
        this.el('line').style.left=pos(skier.x)
        const matched=Math.abs(offset)<=gate.half
        rail.dataset.matched=String(matched)
        rail.setAttribute('aria-label',matched?'已对准旗门':'门心偏'+(offset>0?'右':'左')+Math.abs(offset).toFixed(1)+' 米')
      }
    }
  }
}
