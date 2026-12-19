import { localize, t } from '../i18n/core'
import { pageTitle } from '../brand'
import './ride.css'
import type { WebGLRenderer } from 'three'
import { resort } from '../data/resorts'
import { createNetwork, type Network } from '../lodge/network'
import { inWechat, supportDialog } from '../mobile'
import { Ambience } from '../scene/ambience'
import { clamp } from '../scene/field'
import { gearFrom } from '../scene/motion'
import { RideTraffic } from './fleet'
import { Powder } from './powder'
import type { Mountain, TimeOfDay } from '../scene/world'
import { Avatar } from './avatar'
import { CourseArt } from './course-art'
import { Clearance } from './clearance'
import type { Form, Notify } from './dynamics'
import { Echo } from './echo'
import { Hud } from './hud'
import { RideInput, type RideCommand } from './input'
import { cameraAt, RideLens } from './lens'
import { menuHtml } from './menus'
import { takePhoto } from './photo'
import { Practice } from './practice'
import { Replay } from './replay'
import { mountProfile, selection } from './segments'
import { Session, type RouteOptions } from './session'
import { RideSound } from './sound'
import { SkiSky } from './sky'
import { technique, techniques } from './technique'
import {
  gearNames, modeOf, modes, save, saved, suitColours, validSuit,
  type Action, type Equipment, type Phase, type RunResult, type Mode,
} from './types'
import { shareUrl, target, titleOf, type Display } from './ui'

export type { RunResult } from './types'
export interface Host { world:Mountain; renderer:WebGLRenderer; canvas:HTMLCanvasElement }
const still:Form={tuck:0,grab:0,crash:0,brake:0,catch:0}
const fixed=1/90

function preferences(q:URLSearchParams,net:Network):RouteOptions {
  const route=q.get('route')||resort.hero
  const skill=modeOf(q)==='play'?technique(q.get('skill')):undefined
  const gear=gearFrom(q.get('gear')||(skill?techniques[skill].gear:saved('gear')))
  const suit=q.get('suit')||saved('suit')
  const at=Number(q.get('at'))
  return {
    resort:resort.id, route, at:Number.isFinite(at)?clamp(at):0, mode:modeOf(q),
    gear:gear!=='auto'?gear:['SBX','HP','SS','PGS'].includes(route)?'board':'skis',
    suit:validSuit(suit)?suit.toLowerCase():suitColours[0],
    chair:q.get('vehicle')==='chair', plan:net.decode(q.get('plan')||''), cruise:q.get('auto')==='1',
    skill:skill && techniques[skill].gear===gear?skill:undefined,
  }
}

class Ride implements Display {
  readonly sound=new RideSound()
  readonly lens:RideLens
  readonly replay:Replay
  readonly echo:Echo
  private readonly host:Host
  private readonly traffic:RideTraffic
  private readonly network:Network
  private readonly avatar:Avatar
  private readonly course:CourseArt
  private readonly practice:Practice
  private readonly clearance:Clearance
  private readonly hud:Hud
  private readonly input:RideInput
  private readonly sky:SkiSky
  private readonly air:Ambience
  private readonly wake:Powder
  session!:Session
  menu=''
  phase:Phase='ready'
  day:TimeOfDay='day'
  snow=false
  arrows=true
  clean=false
  trick:Action='auto'
  private previous:Phase='ready'
  private beforeReplay:Phase='running'
  private afterReplay='result'
  private backMenu=''
  private demand=0
  private last=0
  private accumulator=0
  private elapsedSky=0
  private frozen=false
  private transition=0
  private lost=false
  private pending=false
  private frames=0
  private cost=0
  private ratio=1
  private dpr=1
  private active=false
  private photo=false
  private loader=document.querySelector<HTMLElement>('#loader')!

  constructor(host:Host) {
    const {world,canvas}=this.host=host
    const q=new URLSearchParams(location.search)
    this.network=createNetwork(world.atlas)
    this.traffic=new RideTraffic(world)
    this.echo=new Echo(world)
    this.replay=new Replay(this.traffic,world.atlas)
    this.avatar=new Avatar(world,q.get('look')==='ponytail')
    this.lens=new RideLens(world)
    this.lens.set(cameraAt(q.get('camera')))
    this.course=new CourseArt(world.scene)
    this.practice=new Practice(world.scene)
    this.clearance=new Clearance(world.scene)
    this.wake=new Powder(world.scene)
    world.scene.userData.ride=true
    this.sky=new SkiSky(world.scene)
    this.air=new Ambience(world.scene,world.atlas)
    this.hud=new Hud(document.querySelector<HTMLElement>('#interface')!)
    this.input=new RideInput(this.hud.root,canvas,this.command)
    const day=q.get('time')
    const trick=q.get('trick')
    if (trick==='grab'||trick==='spin'||trick==='flip') this.trick=trick
    this.snow=q.get('snow')==='1'
    this.arrows=saved('arrows')!=='0'
    this.setDay(day==='night'||day==='sunset'?day:'day')
    this.bind()
    this.reset(preferences(q,this.network),false)
    this.photo=takePhoto(q,this.session,this.lens,this.wake,world.night.value)
    if(!this.photo && q.get('intro')==='carve' && this.session.options.cruise && this.session.options.skill==='extreme'){
      this.lens.startCarve()
    }
    this.clean=this.photo || q.get('cinema')==='1'
    if (this.photo) this.arrows=q.get('arrows')==='1'
    canvas.setAttribute('aria-label',t('滑雪。方向键转向、加速或刹车，空格腾空，Esc 暂停。'))
    document.getElementById('exhibit')?.setAttribute('aria-label',t('{resort}滑行模拟',{resort:localize(resort.name)}))
    this.resize()
    this.render(0)
    this.loader.querySelector('progress')!.value=1
    this.loader.hidden=true
    document.body.dataset.ready='true'
    this.active=!document.hidden
    if (!this.photo && (q.get('paused')==='0'||(q.get('paused')!=='1'&&this.session.options.cruise))) this.begin()
    this.request()
  }

  private get dialog() { return this.hud.dialog }
  private get moving() { return this.phase==='running'||(this.phase==='replay'&&this.replay.playing) }

  private reset(options:RouteOptions,write=true) {
    if (this.photo) {
      this.photo=false
      this.lens.set(this.lens.number)
      this.arrows=saved('arrows')!=='0'
    }
    this.replay.clear()
    this.hideMenu()
    this.phase=this.previous='ready'
    this.clean=false
    this.input.reset()
    this.session=new Session(this.host.world,this.network,this.traffic,options,{
      cue:this.cue,open:continuous=>this.changed(continuous),record:r=>this.record(r),finish:()=>this.finish(),
    })
    this.changed()
    const s=this.session
    const race=s.skier?.race
    if (race && s.guide.key!==options.route) {
      this.hud.note(t('原道较短，改在 {route} 出发',{route:titleOf(s.item)}))
    } else if (s.skier?.pipe) this.hud.note('持续转向上壁 · 巡航可示范')
    else this.hud.note('')
    this.sound.setLevel(false)
    document.title=pageTitle(t(modes[s.mode])+' · '+localize(resort.name))
    if (write) this.reflect()
  }

  private changed(continuous=false) {
    this.accumulator=0
    if (!continuous) this.replay.clear()
    this.echo.reset(this.session.skier,resort.id)
    if (this.session.skier) this.replay.add(this.session.skier,this.session.options.suit,continuous)
    if (this.session.skier) this.session.skier.preferred=this.trick
    this.lens.reset(continuous)
    this.transition=!continuous && this.phase==='running' && !this.lens.reduced ? .33 : 0
    this.hud.invalidate()
    this.hud.root.style.removeProperty('--rd-cut')
    this.wake.update(null,0,0)
    if (this.phase==='running') this.reflect()
    this.request()
  }

  private begin() {
    if (this.phase!=='ready') return
    if (this.photo) this.reset(this.session.options)
    this.session.start()
    this.phase='running'
    this.sound.setLevel(true)
    this.last=0
    this.request()
  }

  private record(result:RunResult) {
    this.echo.result(result)
    window.dispatchEvent(new CustomEvent<RunResult>('iskiing:run',{detail:result}))
  }

  private finish() {
    this.phase='finished'
    this.clean=false
    this.sound.cue('finish')
    this.show('result')
  }

  private reflect() {
    if (location.protocol==='file:') return
    const s=this.session
    const url=new URL(location.href)
    const q=url.searchParams
    q.set('view',s.mode)
    q.set('route',s.guide.key)
    q.set('gear',s.options.gear)
    q.set('resort',resort.id)
    if (s.guide.start>0) q.set('at',String(s.guide.start))
    else q.delete('at')
    if (s.guide.leg) q.set('plan',s.guide.net.encode(s.guide.plan.slice(s.guide.index)))
    else q.delete('plan')
    if (s.options.cruise) q.set('auto','1')
    else q.delete('auto')
    if (s.options.skill) q.set('skill',s.options.skill)
    else q.delete('skill')
    q.delete('paused')
    if(!s.options.cruise)q.delete('intro')
    for (const k of ['photo','wall','frame','turn','velocity','zoom','azimuth','left','center','rise','cinema']) q.delete(k)
    try { history.replaceState(history.state,'',url) } catch { /* file-like webviews */ }
  }

  private cue:Notify=(message,cue,points)=>{
    this.hud.cue(message,cue,points)
    this.sound.cue(cue,this.session.skier?.race?.combo)
  }

  private setDay(value:TimeOfDay) {
    this.host.world.day=this.day=value
    document.body.dataset.time=value
    this.host.world.light(1,this.lens.radius)
    this.host.renderer.shadowMap.needsUpdate=true
  }

  private panel() {
    const dialog=this.dialog
    const old=dialog.querySelector<HTMLElement>('.rd-panel-body')
    const y=old?.scrollTop??0
    const active=document.activeElement as HTMLElement|null
    const key=active?.dataset.do, value=active?.dataset.value
    dialog.innerHTML=menuHtml(this)
    if (this.menu==='segments') mountProfile(this,dialog)
    if (!dialog.open) dialog.showModal()
    const pane=dialog.querySelector<HTMLElement>('.rd-panel-body')!
    if (old) pane.scrollTop=y
    const first=Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(b=>key && b.dataset.do===key && b.dataset.value===value)
    ;(first??dialog.querySelector<HTMLElement>('.rd-primary, [data-do="close"], [data-do="back"]'))?.focus({preventScroll:true})
  }
  private show(name:string) {
    if (!this.menu) {
      this.previous=this.phase
      this.backMenu=''
    } else if (this.menu==='pause' && name!=='pause') this.backMenu='pause'
    this.input.reset()
    this.menu=name
    if (this.phase!=='finished') this.phase='paused'
    this.clean=false
    this.sound.setLevel(false,name==='result')
    this.host.canvas.blur()
    this.hud.root.dataset.menu=name
    this.dialog.replaceChildren()
    this.panel()
    this.request()
  }
  private hideMenu() {
    this.menu=this.backMenu=''
    this.hud.root.dataset.menu=''
    if (this.dialog.open) this.dialog.close()
  }

  private close(back=false) {
    if (this.phase==='finished') {
      if (this.menu==='review') this.show('result')
      return
    }
    if (back && this.backMenu) {
      this.backMenu=''
      this.show('pause')
      return
    }
    this.hideMenu()
    this.phase=this.previous
    this.last=0
    this.sound.setLevel(this.moving)
    this.host.canvas.focus({preventScroll:true})
    this.request()
  }

  private playReplay(time?:number) {
    if (this.phase==='replay') { this.stopReplay(); return }
    if (!this.replay.begin()) { this.hud.cue('滑行片刻后即可回放'); return }
    this.input.reset()
    this.beforeReplay=this.phase==='paused'?this.previous:this.phase
    this.afterReplay=this.menu==='review'?'review':'result'
    if (time!==undefined) {
      this.replay.seek((time-this.replay.time-1.15)/this.replay.duration)
    }
    this.hideMenu()
    this.phase='replay'
    this.clean=false
    this.hud.invalidate()
    this.lens.reset()
    this.wake.update(null,0,0)
    this.sound.setLevel(true)
    this.last=0
    this.request()
  }
  private stopReplay() {
    this.replay.close()
    this.phase=this.beforeReplay
    this.clean=false
    this.hud.invalidate()
    this.last=0
    this.lens.reset()
    this.wake.update(null,0,0)
    if (this.phase==='finished') this.show(this.afterReplay)
    this.sound.setLevel(this.moving)
    this.request()
  }

  private selectEquipment(gear:Equipment) {
    this.session.equip(gear)
    save('gear',gear)
    try {
      const url=new URL(location.href)
      url.searchParams.set('gear',gear)
      if (!this.session.options.skill) url.searchParams.delete('skill')
      history.replaceState(history.state,'',url)
    } catch { /* URLs in embedded viewers can be read-only. */ }
    if (this.menu) this.panel()
    else this.hud.cue(t('已换上{gear}',{gear:t(gearNames[gear])}))
  }
  private toggleSound() {
    void this.sound.toggle(this.moving).then(()=>{
      if (this.menu) this.panel()
      else this.hud.cue(this.sound.enabled?'声音已开启':'声音已关闭')
      this.request()
    }).catch(()=>this.hud.cue('当前浏览器无法播放声音'))
  }
  private toggleCruise() {
    const s=this.session
    if (s.mode==='race') { this.hud.cue('旗门挑战需要手动滑行'); return }
    s.options.cruise=!s.options.cruise
    this.reflect()
    if (this.menu) this.close()
    if (s.options.cruise) this.begin()
    this.hud.cue(s.options.cruise?'巡航中，转向即可接管':'已切换为手动')
  }
  private desired(key:string,mode:Mode,at=0) {
    const s=this.session
    s.record()
    this.reset({...s.options,mode,route:key,at,cruise:false,plan:[],skill:undefined})
  }
  private async share() {
    const url=shareUrl(this,this.menu==='segments'?selection(this.dialog):undefined)
    try {
      await navigator.clipboard.writeText(url)
      const b=this.dialog.querySelector<HTMLButtonElement>('[data-do="share"] span')
      if (b) b.textContent=t('已复制')
    } catch {
      const field=this.dialog.querySelector<HTMLElement>('#rd-share')
      if (field) {
        field.hidden=false
        const input=field.querySelector('input')!
        input.focus()
        input.select()
      }
    }
  }

  private command:RideCommand=(action,value='')=>{
    const s=this.session
    if (this.phase==='replay' && !['replay','stop-replay','play-replay','play-rate','cycle','camera','orbit','zoom','tap',
      'start','pause','sound','jump','clean'].includes(action)) return
    const replay=this.phase==='replay'
    if (action==='back') {
      s.record()
      location.assign(target('mountain',s))
      return
    }
    if (['gear','trick','lessons','trail','cameras','help','mode','segments'].includes(action)) {
      this.show(action)
      return
    }
    switch (action) {
      case 'start':
        if (replay) this.command('play-replay')
        else this.begin()
        break
      case 'move':
      case 'steer':
        if (s.options.cruise && (action==='steer'||Math.abs(this.input.value.turn)>.1||
          this.input.value.brake>.1||this.input.value.push>.1)) {
          s.options.cruise=false
          this.reflect()
          this.hud.cue('已接管滑行')
        }
        this.begin()
        break
      case 'tap':
        if (this.clean) this.clean=false
        else this.begin()
        break
      case 'jump':case 'flip':case 'spin':case 'grab':
        if (replay) { this.command('play-replay'); break }
        this.begin()
        if (this.phase==='running') s.skier?.jump(action==='jump'?this.trick:action,this.input.value)
        break
      case 'swap': this.selectEquipment(s.options.gear==='board'?'skis':'board');break
      case 'equip':
        if (value==='board'||value==='skis') this.selectEquipment(value)
        break
      case 'suit':
        if (validSuit(value)) {
          save('suit',s.options.suit=value)
          if (this.menu) this.panel()
        }
        break
      case 'select-trick':
        if (value==='auto'||value==='grab'||value==='spin'||value==='flip') this.trick=value
        if (s.skier) s.skier.preferred=this.trick
        this.panel()
        break
      case 'learn': {
        if (!s.skier || s.mode==='race') break
        const skill=s.skier.pipe?undefined:technique(value)
        if (skill) s.equip(techniques[skill].gear)
        s.options.skill=skill
        s.options.cruise=true
        this.close()
        this.begin()
        this.reflect()
        this.hud.cue(t(skill?techniques[skill].title:'巡航')+' · '+t('转向接管'))
        break
      }
      case 'leave-lesson':
        s.options.skill=undefined
        s.options.cruise=false
        this.close()
        this.reflect()
        this.hud.cue('已结束练习')
        break
      case 'cycle':case 'camera':
        this.lens.set(action==='cycle'?this.lens.number+1:Number(value))
        if (this.menu) this.close()
        this.hud.cue(t('镜头 {number}',{number:this.lens.number+1})+' · '+t(this.lens.name))
        break
      case 'orbit': this.lens.rotate(Number(value)); break
      case 'zoom': this.lens.scale(Number(value)); break
      case 'clean':
        if (this.menu) this.close()
        this.clean=!this.clean
        break
      case 'sound': this.toggleSound(); break
      case 'cruise': this.toggleCruise(); break
      case 'rate':
        if (s.lift) s.liftRate=s.liftRate===1?4:s.liftRate===4?12:1
        break
      case 'seat': s.board(!s.options.chair); this.lens.reset(); break
      case 'skip': s.skipLift(); break
      case 'stay':case 'choose':case 'left':case 'right': {
        if (s.mode==='race') break
        const guide=s.guide
        const planned=!!guide.leg
        let chosen
        if (action==='stay') guide.choose()
        else if (action==='left'||action==='right') chosen=guide.side(action==='left'?-1:1)
        else {
          chosen=guide.resolve(value)
          if (!chosen || guide.distance(chosen)<-.1) {
            this.hud.cue('已过岔口，可重新选择线路')
            break
          }
          guide.choose(chosen)
        }
        if (this.menu) this.close()
        if (planned && !guide.leg) this.reflect()
        this.hud.cue(chosen?t('预选 {route}',{route:titleOf(guide.net.items.get(chosen.to)!)}):'继续当前路线')
        break
      }
      case 'pause':
        if (replay) this.stopReplay()
        else if (this.menu) this.close()
        else this.show('pause')
        break
      case 'close': this.close(true); break
      case 'resume': {
        const start=this.previous==='ready' && this.menu==='pause'
        this.close()
        if (start) this.begin()
        break
      }
      case 'restart':
        s.record()
        this.reset({...s.options})
        this.begin()
        break
      case 'onward':case 'continue': {
        const exit=action==='onward'?s.onward:s.guide.resolve(value)
        if (!exit) break
        this.hideMenu()
        this.phase='running'
        s.transfer(exit)
        this.sound.setLevel(true)
        break
      }
      case 'change':
        if (value===s.mode) this.close()
        else if (value==='race'||value==='play') this.desired(s.guide.key,value)
        break
      case 'new-route': {
        const pick=selection(this.dialog)
        if (pick && this.network.items.has(pick.key)) {
          this.desired(pick.key,s.mode,pick.at)
          this.begin()
        }
        break
      }
      case 'share': void this.share(); break
      case 'replay': this.playReplay(); break
      case 'review':
        if (s.finished && s.skier?.race) this.show('review')
        break
      case 'watch-gate': {
        const split=s.skier?.race?.gates[Number(value)]?.split
        if (split && s.finished) this.playReplay(split.time)
        break
      }
      case 'stop-replay': this.stopReplay(); break
      case 'play-replay':
        if (this.replay.progress>=1) this.replay.seek(0)
        this.replay.playing=!this.replay.playing
        this.sound.setLevel(this.moving)
        break
      case 'play-rate':
        this.replay.speed=this.replay.speed===1?.35:this.replay.speed===.35?.65:1
        break
      case 'time':
        if (value==='day'||value==='sunset'||value==='night') this.setDay(value)
        this.panel()
        break
      case 'snow':
        this.snow=!this.snow
        this.panel()
        break
      case 'arrows':
        this.arrows=!this.arrows
        save('arrows',this.arrows?'1':'0')
        this.panel()
        break
      case 'ghost':
        this.echo.enabled=!this.echo.enabled
        save('showGhost',this.echo.enabled?'1':'0')
        this.panel()
        break
    }
    this.request()
  }

  private request=()=>{
    this.demand=4
    if (this.pending || !this.active) return
    this.pending=true
    this.last=0
    this.host.renderer.setAnimationLoop(this.render)
  }
  private suspend() {
    if (this.pending) this.host.renderer.setAnimationLoop(null)
    this.last=0
    this.pending=false
  }
  private resize=()=>{
    const {canvas,renderer}=this.host
    const w=canvas.clientWidth,h=canvas.clientHeight
    if (!w || !h) return
    const touch=matchMedia('(pointer:coarse)').matches
    const pixels=inWechat?1440000:touch?1800000:3200000
    this.dpr=Math.min(devicePixelRatio,inWechat?1.65:2,Math.sqrt(pixels/(w*h)))*this.ratio
    renderer.setPixelRatio(this.dpr)
    renderer.setSize(w,h,false)
    this.lens.resize(w,h)
    this.request()
  }
  private render=(now:number)=>{
    if (this.lost || this.frozen || document.hidden) return
    const elapsed=this.last?Math.max(0,(now-this.last)/1000):0
    const dt=Math.min(elapsed,.123)
    this.last=now
    const {renderer,world}=this.host
    const s=this.session
    let sim=0
    if (this.phase==='running') {
      this.accumulator+=dt
      while (this.accumulator>=fixed && this.phase==='running') {
        this.accumulator-=fixed
        s.step(fixed,this.input.value)
        if (s.skier) {
          this.replay.add(s.skier,s.options.suit)
          this.echo.add()
        }
        sim+=fixed
      }
      this.elapsedSky+=sim
    } else if (this.phase==='replay' && this.replay.playing) {
      this.replay.update(dt)
      sim=dt*this.replay.speed
      if (!this.replay.playing) this.sound.setLevel(false)
    }
    this.traffic.flush()
    const projected=this.replay.shadow
    const rider=projected??s.skier?.rider
    const subject=projected??s.guest
    const form=projected?this.replay.form:s.skier?.form??still
    if(!s.options.cruise || !s.options.skill)this.lens.endCarve()
    this.lens.update(subject,this.moving?dt:0,form,this.phase==='ready' && !this.photo)
    if (s.skier?.race && s.skier.race.laps>1) {
      const d=projected?this.replay.distance:s.skier.s
      const len=s.skier.race.length
      const edge=clamp(Math.round(d/len),1,s.skier.race.laps-1)*len
      const fade=clamp(1-Math.abs(d-edge)/Math.max(.54,subject.speed*.245))
      this.hud.root.style.setProperty('--rd-cut',String(fade*fade*(3-2*fade)))
    } else if (this.transition>0) {
      this.transition=Math.max(0,this.transition-dt)
      this.hud.root.style.setProperty('--rd-cut',String((this.transition/.33)**2))
    }
    const camera=this.lens.camera
    this.clearance.update(camera,subject)
    this.traffic.eyeView=this.lens.eye
    this.traffic.draw(camera)
    const track=projected?this.replay.segment:s.skier
    const lesson=!!s.options.skill && !track?.pipe && !this.photo
    this.practice.draw(track,s.options.skill,lesson && this.arrows && !this.lens.introducing,projected?this.replay.distance:s.distance)
    this.course.update(track,this.arrows && !lesson,
      projected?this.replay.lap:s.skier?.lap,projected?this.replay.time:s.time)
    this.avatar.draw(rider,form,projected?this.replay.suit:s.options.suit,this.lens.eye)
    if (projected) this.echo.hide()
    else this.echo.draw()
    this.wake.update(rider??null,sim,world.night.value,form.brake)
    const rewind=projected?this.replay.duration-this.replay.elapsed:0
    this.sky.update(this.day,this.snow,this.photo?s.time:Math.max(0,this.elapsedSky-rewind))
    this.air.snow=this.snow
    this.air.update(sim,camera,this.lens.radius,world.night.value)
    this.sound.update(subject,sim,form)
    world.light(1,this.lens.radius)
    world.project(camera,renderer.shadowMap.needsUpdate)
    this.hud.draw(this,now,!this.moving)
    renderer.render(world.scene,camera)
    if (this.moving && elapsed>0 && elapsed<.3) {
      this.cost+=elapsed
      if (++this.frames>=90) {
        if (this.cost>3.25 && this.dpr>1.04) {
          this.ratio*=Math.max(.8,1/this.dpr)
          this.resize()
        }
        this.frames=this.cost=0
      }
    }
    if (!this.moving && --this.demand<=0) this.suspend()
  }

  private visibility=()=>{
    this.last=this.accumulator=0
    this.active=!document.hidden && !this.lost && !this.frozen
    if (this.active) {
      this.request()
      return
    }
    this.suspend()
    this.sound.setLevel(false)
    this.input.reset()
    if (this.phase==='running') this.show('pause')
    if (this.phase==='replay') this.replay.playing=false
  }

  private bind() {
    const {canvas,renderer}=this.host
    supportDialog(this.dialog)
    if (this.dialog.classList.contains('basic-dialog')) {
      this.dialog.addEventListener('keydown',e=>{
        if (e.key==='Escape') {
          e.preventDefault()
          e.stopImmediatePropagation()
          this.close(true)
        } else if (e.key==='Tab') {
          const controls=Array.from(this.dialog.querySelectorAll<HTMLElement>('button,a[href],input,select'))
            .filter(b=>!b.matches(':disabled') && b.offsetWidth>0)
          const first=controls[0],last=controls[controls.length-1]
          if (document.activeElement===(e.shiftKey?first:last)) {
            e.preventDefault()
            ;(e.shiftKey?last:first)?.focus()
          }
        }
      },true)
    }
    this.dialog.addEventListener('cancel',e=>{e.preventDefault(); this.close(true)})
    this.dialog.addEventListener('click',e=>{
      if (e.target===this.dialog && this.phase!=='finished') this.close(true)
      if ((e.target as Element)?.closest('a[href]') && !e.metaKey && !e.ctrlKey) this.session.record()
    })
    this.dialog.addEventListener('input',e=>{
      const el=e.target as HTMLInputElement
      if (el.type==='color' && validSuit(el.value)) {
        this.session.options.suit=el.value
        save('suit',el.value)
        for (const b of this.dialog.querySelectorAll<HTMLElement>('[data-do="suit"]')) {
          b.setAttribute('aria-pressed',String(b.dataset.value===el.value))
        }
        this.request()
      }
    })
    this.hud.root.querySelector<HTMLInputElement>('[data-replay]')!.addEventListener('input',e=>{
      this.replay.playing=false
      this.replay.seek((e.target as HTMLInputElement).valueAsNumber/1000)
      this.sound.setLevel(false)
      this.lens.reset()
      this.wake.update(null,0,0)
      this.request()
    })
    if (typeof ResizeObserver!=='undefined') new ResizeObserver(this.resize).observe(canvas)
    else window.addEventListener('resize',this.resize)
    window.visualViewport?.addEventListener('resize',this.resize)
    window.addEventListener('orientationchange',()=>{this.input.reset(); this.resize()})
    document.addEventListener('iskiing:invalidate',event=>{
      if (event instanceof CustomEvent && event.detail?.shadows) renderer.shadowMap.needsUpdate=true
      this.request()
    })
    document.addEventListener('visibilitychange',this.visibility)
    document.addEventListener('freeze',()=>{this.frozen=true; this.visibility()})
    document.addEventListener('resume',()=>{this.frozen=false; this.visibility()})
    window.addEventListener('pagehide',e=>{
      if (!e.persisted) this.session.record()
      this.frozen=true
      this.visibility()
    })
    window.addEventListener('pageshow',()=>{this.frozen=false;this.visibility()})
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.lost=true
      this.visibility()
      this.loader.hidden=false
      this.loader.querySelector('strong')!.textContent=t('正在恢复滑行画面')
    })
    canvas.addEventListener('webglcontextrestored',()=>{
      this.lost=false
      this.course.recover()
      renderer.shadowMap.needsUpdate=true
      this.loader.hidden=true
      this.visibility()
    })
  }
}

export function startRide(host:Host) { new Ride(host) }
