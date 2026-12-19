import { galleryLink,relayStations } from '../data/series'
import { supportDialog } from '../mobile'
import '../styles/chrome.css'
import '../styles/markers.css'
import '../styles/panels.css'
import '../styles/viewer-locales.css'
import { publicItems, itemKey, isLift, itemLevel, resort, findResort, type Item, type Category, type CircuitLeg } from '../data/resorts'
import { lang, localize, t as tr } from '../i18n/core'
import { lineTitle, escapeText, keepLanguage } from './labels'
import type { Mountain, TimeOfDay } from '../scene/world'
import type { CameraRig } from '../scene/camera'
import type { Guest, Traffic } from '../scene/traffic'
import { Carrier, Rider, gearFrom, type Gear } from '../scene/motion'
import { GearSelector, gearLabel } from './gear'
import { Ambience, AlpineSound } from '../scene/ambience'
import { Routes } from '../scene/routes'
import { $, action, button, mark, mountChrome } from './chrome'
import { icon } from './icons'
import { Markers } from './markers'
import { Numbers } from './numbers'
import { Panel } from './panel'
import { lineupFrom, stepThrough, storeOrder, type Lineup } from '../data/lineup'
import { Journey } from './journey'
import { openDialog, Popover, times } from './options'

type View='home'|'detail'|'follow'|'tour'|'focus'|'show'
const modes=['home','ski','ride','tour']
const speedSteps=[.5,1,2,4]
const highlights=[0,1,3,10,12,15]

export class Interface {
  speed=1
  playing=true
  private active=!document.hidden
  readonly world:Mountain
  readonly rig:CameraRig
  readonly traffic:Traffic
  private readonly items:Item[]
  private readonly markers:Markers
  private readonly numbers:Numbers
  private readonly keepNumbers=new URLSearchParams(location.search).get('labels')==='1'
  private readonly lines:Routes
  private readonly panel:Panel
  private readonly journey:Journey
  private readonly popup:Popover
  private readonly boards=new GearSelector()
  private readonly cleanShow=new URLSearchParams(location.search).get('cinema')==='1'
  private readonly sound=new AlpineSound()
  private readonly air:Ambience
  private readonly canvas=$('#stage')
  private readonly modal:HTMLDialogElement
  private cinema=false
  private view:View='home'
  private current:Item|null=null
  private shot=0
  private relay?:{zone:string,ids:string[],i:number}
  private switching=false
  private tourTime=0
  private preferChair=false
  private circuit=false
  private loopIndex=0
  private readonly loopSteps:CircuitLeg[]=resort.cycle??[['L'+resort.lift,0,1],[resort.hero,0,1]]
  private legLap=0
  private lineup?:Lineup
  private pressed:Guest|null=null
  private lastHover=0
  private toastTimer=0
  private lastRun:string=resort.hero
  private lastLift='L'+resort.lift

  constructor(world:Mountain,rig:CameraRig,traffic:Traffic) {
    this.world=world
    this.rig=rig
    this.traffic=traffic
    this.items=publicItems(world.atlas)
    mountChrome(world.atlas)
    this.modal=$<HTMLDialogElement>('#modal')
    supportDialog(this.modal)
    this.markers=new Markers(rig)
    this.lines=new Routes(world,rig)
    this.numbers=new Numbers(this.items,rig,key=>this.lines.hover=key)
    this.journey=new Journey(world.atlas)
    this.popup=new Popover()
    this.air=new Ambience(world.scene,world.atlas)
    this.panel=new Panel(this.items,world.atlas.datum,id=>this.select(id),
      k=>this.filter(k),t=>{if(this.current)this.rig.view(this.current,t)},k=>this.lines.hover=k)
    rig.panelArea=()=>this.panel.el.hidden?undefined:this.panel.el.getBoundingClientRect()
    this.playing=!rig.reduced
    this.bind()
    this.mode('home')
    this.transport()
    this.initializeFromLink()
    if(resort.sectors?.length)this.attachSectorMenu(resort.sectors)
  }

  private item(key:string){return this.items.find(r=>itemKey(r)===key)}
  private announce(text:string){$('#announce').textContent=localize(text)}
  private hint(text:string) {
    const el=$('#hint')
    el.textContent=localize(text)
    el.hidden=false
    clearTimeout(this.toastTimer)
    this.toastTimer=window.setTimeout(()=>el.hidden=true,2400)
    this.announce(text)
  }

  private initializeFromLink(){
    const q=new URLSearchParams(location.search)
    const key=q.get('route')||''
    this.preferChair=q.get('vehicle')==='chair'
    this.traffic.gear=gearFrom(q.get('gear'))
    const time=q.get('time')
    if(time==='night'||time==='sunset') this.setTime(time)
    if(q.get('snow')==='1')this.air.snow=true
    if(q.get('map')==='1')this.lines.colored=true
    if(q.get('scale')==='true')this.traffic.exact=true
    const speed=Number(q.get('speed'))
    if(speedSteps.includes(speed))this.speed=speed
    const at=Number(q.get('at'))
    const progress=q.has('at')&&Number.isFinite(at)?Math.max(0,Math.min(1,at)):undefined
    const zone=q.get('relay')||''
    const ids=relayStations(zone)
    if(import.meta.env.MODE!=='miniature'&&q.get('view')==='show'&&ids?.includes(resort.id)){
      const i=ids.indexOf(resort.id)
      const gallery=zone==='world'?'?view=world':zone.startsWith('world-')?'?view=world&country='+zone.slice(6):galleryLink(resort.id)
      this.relay={zone,ids,i}
      const menu=document.createElement('nav')
      menu.className='relay-control glass'
      menu.setAttribute('aria-label','雪场连播')
      menu.innerHTML=`<a href="${gallery}">${icon('left',16)} 选站</a>
        <span>${tr('连播 {n} / {count}',{n:i+1,count:ids.length})}</span>
        ${action('relay-prev','上一座雪场','left')}
        ${action('relay-play','暂停连播','pause')}
        ${action('relay-next','下一座雪场','right')}`
      $('#story').prepend(menu)
    }
    const shot=Number(q.get('shot'))
    if(q.get('view')==='show')this.showcase(Number.isInteger(shot)&&shot>0&&shot<=resort.show.length?shot-1:0)
    else if(q.get('view')==='tour')this.startTour(Number.isInteger(shot)&&shot>0&&shot<=resort.tour.length?shot-1:0)
    else if(q.get('view')==='sequence'){
      const chosen=lineupFrom(this.items,q)
      if(chosen)this.playSequence(chosen,progress)
    }
    else if(q.get('view')==='loop'){
      const leg=Number(q.get('leg'))-1
      const found=this.loopSteps.findIndex(([id])=>id===key)
      this.followLoop(Number.isInteger(leg)&&this.loopSteps[leg]?.[0]===key?leg:Math.max(0,found),progress)
    }
    else if(q.get('view')==='ski')this.follow(key||this.lastRun,progress)
    else if(q.get('view')==='ride')this.follow(key||this.lastLift,progress)
    else if(key)this.select(key)
    else if(q.get('spin')==='1')this.rig.spinning=true
    if(this.view==='follow'){
      const guest=this.traffic.hero
      const n=Number(q.get('rider'))
      if(guest instanceof Rider&&Number.isInteger(n)&&n>0&&progress!==undefined){
        const rider=this.traffic.riders.filter(r=>r.name===guest.name)[n-1]
        if(rider&&rider!==guest){
          this.traffic.hero=rider
          this.traffic.seek(this.boundProgress(progress))
          this.legLap=rider.lap
          this.rig.follow(rider)
          this.syncGear()
        }
      }
      if(q.get('camera')==='eye')this.switchEye(true)
      this.rig.restoreFraming(q.get('framing'))
    }
    if(q.get('paused')==='0') this.playing=true
    else if(q.get('paused')==='1'||this.rig.reduced)this.playing=false
    this.transport()
    if(q.get('cinema')==='1'&&!this.cinema)this.cinemaMode()
  }

  private cinemaMode(){
    this.cinema=!this.cinema
    this.popup.close()
    document.body.dataset.cinema=String(this.cinema)
    this.tooltip(null)
    this.lines.hover=''
    this.canvas.focus({preventScroll:true})
    if(!this.cinema&&this.view==='show'){
      window.clearTimeout(this.toastTimer)
      $('#hint').hidden=true
      if(this.current&&this.traffic.hero){
        this.mode('follow')
        this.journey.show(this.current,null,t=>this.seek(t))
        this.syncGear()
        this.switchEye(this.rig.eyeView)
      }else this.home()
    }else if(this.cinema&&this.view!=='show'&&!new URLSearchParams(location.search).has('cinema')){
      this.hint('轻点画面或按 H 恢复控件')
    }
  }

  private switchEye(active:boolean) {
    this.rig.eye(active)
    this.traffic.eyeView=active
    document.body.dataset.eye=String(active)
    button('eye')?.setAttribute('aria-pressed',String(active))
    button('chase')?.setAttribute('aria-pressed',String(!active))
  }

  private mode(view:View) {
    if(this.view==='show'&&view!=='show'){
      $('#story').hidden=true
      this.cinema=false
      document.body.dataset.cinema='false'
    }
    if(view!=='follow'&&this.rig.eyeView)this.switchEye(false)
    this.pressed=null
    if(view!=='follow'){this.circuit=false;this.lineup=undefined}
    document.body.dataset.sequence=String(!!this.lineup)
    document.body.dataset.circuit=String(this.circuit)
    this.view=view
    this.rig.presentation=view==='show'
    document.body.dataset.view=view
    this.lines.hidden=['follow','tour','focus','show'].includes(view)
    this.lines.hover=''
    this.tooltip(null)
    this.markers.set(view==='detail'?this.current:null)
    const active=view==='tour'?'tour':view==='follow'&&this.current?(isLift(this.current)?'ride':'ski'):'home'
    for(const name of modes) button(name).setAttribute('aria-pressed',String(name===active))
    if(view!=='follow'&&view!=='tour')this.journey.close()
    if(view!=='detail')this.lines.selected=''
    if(view!=='tour'&&view!=='follow')this.traffic.hero=null
    if(view==='focus')this.hint(tr('拖动环视{name}，点击全景返回',{name:localize(resort.summit.name)}))
  }

  private filter(category:Category|null) {
    this.lines.category=category
    document.querySelectorAll<HTMLButtonElement>('.legend button').forEach(el=>{
      el.setAttribute('aria-pressed',String(el.dataset.level===category))
    })
  }

  private attachSectorMenu(sectors:NonNullable<typeof resort.sectors>){
    const label=document.createElement('label')
    label.className='sector-menu'
    label.innerHTML='<span></span>'+icon('down',14)
    const list=document.createElement('select')
    list.setAttribute('aria-label','选择上山线附近的片区')
    list.add(new Option(tr('全区总览'),'0'))
    sectors.forEach(({title},i)=>list.add(new Option((i+1)+' · '+localize(title),String(i+1))))
    label.append(list)
    $('.open-index').append(label)
    list.onchange=()=>this.home(list.selectedIndex)
    if(this.view==='home' && this.panel.el.hidden){
      const q=new URLSearchParams(location.search)
      const n=q.has('sector')?Number(q.get('sector')):1
      if(sectors[n-1]&&!q.has('spin'))this.home(n)
      else this.updateSector(0)
    }else this.updateSector(0)
  }

  private updateSector(n:number){
    const menu=document.querySelector<HTMLSelectElement>('.sector-menu select')
    if(!menu)return
    menu.selectedIndex=n
    this.lines.sector=n>0
    document.body.dataset.sector=String(n>0)
    const sector=resort.sectors?.[n-1]
    menu.title=localize(sector?.title||'选择片区')
    $('.sector-menu span').textContent=sector?tr('片区 {n}/{count}',{n,count:resort.sectors!.length}):tr('选片区')
    this.markers.viewSector(n)
  }

  private home(sector=0) {
    this.current=null
    this.panel.close()
    this.popup.close()
    this.filter(null)
    this.mode('home')
    this.updateSector(sector)
    if(resort.sectors)this.rig.cutToNext()
    this.rig.home(true,sector)
    this.announce(sector?tr('已切换到 {name} 周边',{name:localize(resort.sectors![sector-1].title)}):'已回到全景')
  }

  private index(category:Category='all',restore=false) {
    this.current=null
    this.mode('home')
    this.panel.index(category,restore)
    this.filter(category)
    this.updateSector(0)
    this.rig.index()
  }

  private select(key:string) {
    const item=this.item(key)
    if(!item)return
    this.current=item
    if(isLift(item))this.lastLift=key
    else this.lastRun=key
    this.filter(null)
    this.mode('detail')
    this.lines.selected=key
    this.panel.show(item)
    this.rig.detail(item)
    this.announce(tr('{line}，已定位到线路',{line:lineTitle(item)}))
  }

  private playSequence(state:Lineup,at=0){
    const key=state.order[state.index]
    if(key)this.follow(key,at,false,undefined,state)
  }

  private followLoop(i:number,at?:number){
    const n=this.loopSteps.length
    this.loopIndex=(i+n)%n
    const [key,start,end]=this.loopSteps[this.loopIndex]
    this.follow(key,Math.min(end,Math.max(start,at??start)),true)
  }

  private boundProgress(t:number){
    if(!this.circuit)return t
    const [,start,end]=this.loopSteps[this.loopIndex]
    return Math.min(end,Math.max(start,t))
  }

  private follow(key:string,progress?:number,circuit=false,picked?:Guest,lineup?:Lineup){
    const item=this.item(key)
    if(!item)return
    this.panel.close()
    this.current=item
    if(isLift(item))this.lastLift=key
    else this.lastRun=key
    const guest=picked??this.traffic.follow(item,progress,this.preferChair)
    if(picked){
      this.traffic.hero=picked
      if(picked instanceof Carrier&&picked.lift.type==='mixed')this.preferChair=!picked.cabin
    }
    if (!guest)return
    this.circuit=circuit
    this.lineup=lineup
    this.legLap=guest.lap
    this.filter(null)
    this.mode('follow')
    this.rig.follow(guest)
    this.journey.show(item,null,t=>this.seek(t),circuit?{
      leg:this.loopSteps[this.loopIndex],index:this.loopIndex,count:this.loopSteps.length,
      next:this.item(this.loopSteps[(this.loopIndex+1)%this.loopSteps.length][0]),
    }:undefined,lineup)
    // A newly chosen line should never show the previous (or empty) readout
    // while waiting for the next frame or a delayed texture.
    this.journey.update(guest,this.world.atlas.datum,null,true)
    this.syncGear()
    this.switchEye(this.rig.eyeView)
    this.playing=true
    this.transport()
    this.announce(tr(lineup?'连播第 {n} 条，{line}':circuit?(isLift(item)?'环游上山，搭乘{line}':'环游下滑，跟随{line}'):'跟随 {line}',{n:(lineup?.index??0)+1,line:lineTitle(item)}))
  }

  private seek(t:number) {
    this.rig.scrub()
    this.traffic.seek(this.boundProgress(t))
    // Direct manipulation must update the slider, altitude and locator in
    // this same event, including while paused on a slow or idle frame.
    this.journey.update(this.traffic.hero,this.world.atlas.datum,null,true)
  }

  private swapVehicle() {
    const hero=this.traffic.hero
    if(!(hero instanceof Carrier)||hero.lift.type!=='mixed')return
    this.preferChair=hero.cabin
    const guest=this.traffic.follow(hero.lift,hero.fraction,this.preferChair)
    if(!guest)return
    this.legLap=guest.lap
    this.rig.cutToNext()
    this.rig.follow(guest)
    this.announce(this.preferChair?'已换到吊椅':'已换到吊箱')
  }

  private syncGear(){
    const {hero,gear}=this.traffic
    const show=this.view==='show'
    const parent=show?(this.cleanShow?null:$('#story')):hero instanceof Rider?$('#gear-slot'):null
    this.boards.place(parent,hero,gear)
    if(show){
      const shot=resort.show[this.shot]
      let detail=localize(shot.detail)
      if(hero instanceof Rider && gear!=='auto'){
        const label=localize((hero.cross?'四人':'')+gearLabel[gear])
        const text=localize(shot.detail.replace(/^(四人)?(双板|单板)　\/　/,''))
        detail=(hero.run.level==='park'&&hero.board!==hero.defaultBoard?tr('{gear}体验',{gear:label}):label)+'　/　'+text
      }
      $('.story-detail').textContent=detail
    }
  }

  private switchGear(value:Gear){
    const {hero}=this.traffic
    if(!(hero instanceof Rider)&&this.view!=='show')return
    this.traffic.gear=value
    this.syncGear()
    if(hero instanceof Rider){
      this.announce(tr(value==='auto'?'已恢复线路预设，当前为{gear}':'已切换为{gear}',{gear:tr(hero.board?'单板':'双板')}))
    }else this.hint(value==='auto'?'已恢复线路预设':tr('下个滑行镜头使用{gear}',{gear:tr(gearLabel[value])}))
  }

  private changeStation(direction:number){
    if(!this.relay||this.switching)return
    this.switching=true
    const {zone,ids,i}=this.relay
    const next=ids[(i+direction+ids.length)%ids.length]
    const query=new URLSearchParams({view:'show',resort:next,relay:zone,speed:String(this.speed),
      paused:this.playing?'0':'1',gear:this.traffic.gear})
    // Keep Back useful, even after visiting every mountain in a region.
    location.replace('?'+keepLanguage(query))
  }

  private showcase(n:number) {
    this.panel.close()
    if(this.view==='show')this.rig.cutToNext()
    this.shot=(n+resort.show.length)%resort.show.length
    this.tourTime=0
    this.mode('show')
    if(!this.cinema)this.cinemaMode()
    const shot=resort.show[this.shot]
    this.air.snow=!!shot.snow
    this.setTime(shot.time||'day')
    this.current=shot.path?this.item(shot.path)!:null
    if(this.current){
      const guest=this.traffic.follow(this.current,shot.at)
      if(guest)this.rig.follow(guest)
      this.switchEye(!!shot.eye)
    }else if(shot.point)this.rig.focus(shot.point,shot.radius!,shot.yaw)
    else {this.rig.home(true,resort.sectors&&n===0?1:0);this.rig.spinning=true}
    $('#story').hidden=false
    const count=document.createElement('bdi')
    count.dir='ltr'
    count.textContent=this.relay?(highlights.indexOf(this.shot)+1||1)+' / '+highlights.length:
      String(this.shot+1).padStart(2,'0')+' / '+resort.show.length
    $('#chapter').replaceChildren(this.relay?localize(resort.name)+' · ':'',count)
    $('.story-title').textContent=localize(shot.title)
    this.syncGear()
    this.announce(localize(shot.title)+(lang==='zh'||lang==='ja'?'，':lang==='ar'?'، ':', ')+$('.story-detail').textContent)
    this.playing=true
    this.transport()
  }

  private startTour(n:number) {
    this.panel.close()
    this.shot=(n+resort.tour.length)%resort.tour.length
    this.tourTime=0
    this.mode('tour')
    const scene=resort.tour[this.shot]
    this.traffic.hero=null
    this.current=scene.path?this.item(scene.path)!:null
    if(this.current) {
      const guest=this.traffic.follow(this.current,scene.at)
      if(guest)this.rig.follow(guest)
    } else if(scene.point) this.rig.focus(scene.point,scene.radius!,scene.yaw)
    else this.rig.home()
    this.journey.show(this.current,this.shot,()=>{})
    this.syncGear()
    this.announce(scene.title)
    this.playing=true
    this.transport()
  }

  private step(n:number){
    if(this.view==='tour'){this.startTour(this.shot+n);return}
    const current=this.current
    if(!current)return
    if(this.lineup){
      const resume=this.playing
      this.rig.cutToNext()
      this.playSequence(stepThrough(this.lineup,n))
      if(!resume){this.playing=false;this.transport()}
      return
    }
    if(this.circuit){
      const resume=this.playing
      this.rig.cutToNext()
      this.followLoop(this.loopIndex+n)
      if(!resume){this.playing=false;this.transport()}
      return
    }
    const list=this.items.filter(r=>itemLevel(r)===itemLevel(current)||
      (isLift(r)===isLift(current) && itemLevel(r)!=='park' && itemLevel(current)!=='park'))
    this.follow(itemKey(list[(list.indexOf(current)+n+list.length)%list.length]))
  }

  setActive(value:boolean) {
    this.active=value
    this.sound.setLevel(this.active&&this.playing)
  }

  private transport() {
    const desc=tr(this.playing?'暂停动画':'播放动画')
    if(this.relay){
      const toggle=button('relay-play')
      toggle.innerHTML=icon(this.playing?'pause':'play',16)
      toggle.setAttribute('aria-label',toggle.title=tr(this.playing?'暂停连播':'继续连播'))
    }
    const play=button('play')
    play.innerHTML=icon(this.playing?'pause':'play',17)
    play.title=desc
    play.setAttribute('aria-label',desc)
    const speed=button('speed')
    speed.textContent=this.speed+'×'
    speed.setAttribute('aria-label',tr('模拟速度 {speed} 倍，点击切换',{speed:this.speed}))
    this.sound.setLevel(this.active&&this.playing)
  }

  private setTime(time:TimeOfDay) {
    this.world.day=time
    document.body.dataset.time=time
    button('weather').setAttribute('aria-label',tr('{time}，切换光照与天气',{time:tr(times[time][0])}))
    button('weather').innerHTML=icon(times[time][1],19)+'<span>'+tr(times[time][0])+'</span>'+icon('down',15)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',time==='night'?'#142f50':time==='sunset'?'#f5dbc7':'#e0eff9')
  }

  private toggleSetting(key:string) {
    if(key==='tags')this.markers.enabled=!this.markers.enabled
    if(key==='color')this.lines.colored=!this.lines.colored
    if(key==='exact')this.traffic.exact=!this.traffic.exact
    if(key==='snow')this.air.snow=!this.air.snow
    const el=button(key)
    el.setAttribute('aria-checked',String(el.getAttribute('aria-checked')!=='true'))
  }

  private async toggleSound(){
    try {
      await this.sound.toggle()
      const b=button('sound')
      const on=this.sound.enabled
      this.sound.setLevel(this.active&&this.playing)
      b.innerHTML=icon(on?'audio':'mute')
      b.setAttribute('aria-label',tr(on?'关闭环境音':'开启环境音'))
      b.title=b.getAttribute('aria-label')!
    } catch {this.hint('当前浏览器暂不支持环境音')}
  }

  private async share(moment=false){
    if(!this.current)return
    const link=new URL(location.href)
    link.search=link.hash=''
    const q=keepLanguage(link.searchParams)
    q.set('resort',resort.id)
    q.set('route',itemKey(this.current))
    if(this.world.day!=='day')q.set('time',this.world.day)
    if(this.air.snow)q.set('snow','1')
    if(this.traffic.gear!=='auto')q.set('gear',this.traffic.gear)
    const hero=this.traffic.hero
    if(moment&&hero&&this.view==='follow'){
      q.set('view',this.lineup?'sequence':this.circuit?'loop':hero instanceof Carrier?'ride':'ski')
      if(this.lineup)storeOrder(q,this.items,this.lineup)
      if(hero instanceof Rider){
        q.set('rider',String(this.traffic.riders.filter(r=>r.name===hero.name).indexOf(hero)+1))
      }
      if(this.preferChair)q.set('vehicle','chair')
      if(this.circuit)q.set('leg',String(this.loopIndex+1))
      q.set('at',(hero instanceof Rider?hero.progress:hero.fraction).toFixed(6))
      if(this.rig.eyeView)q.set('camera','eye')
      const framing=this.rig.framing.map(x=>Number(x.toFixed(5))).join(',')
      if(framing!=='0,0,1')q.set('framing',framing)
      if(this.speed!==1)q.set('speed',String(this.speed))
      if(this.traffic.exact)q.set('scale','true')
      if(this.lines.colored)q.set('map','1')
      q.set('locator',this.journey.showingMap?'1':'0')
      q.set('paused',this.playing?'0':'1')
    }
    const local=location.protocol==='file:'
    const label=tr(local?'线路名称':moment?'跟拍链接':'线路链接')
    const content=local?lineTitle(this.current):link.href
    try {
      await navigator.clipboard.writeText(content)
      this.hint(tr('已复制{label}',{label}))
    } catch {
      this.modal.innerHTML=`<div class="panel-head"><h2 id="modalHeading">${label}</h2>${action('modal-close','关闭窗口','close')}</div>
        <div class="manual-copy"><p>浏览器未允许自动复制，可在下方手动复制。</p><input readonly aria-label="${label}"></div>`
      const field=this.modal.querySelector('input')!
      field.value=content
      this.modal.showModal()
      field.focus()
      field.select()
    }
  }

  private fullscreenIcon(){
    const b=button('full')
    const enabled=!!document.fullscreenElement
    b.innerHTML=icon(enabled?'exit':'expand',19)
    b.title=tr(enabled?'退出全屏':'进入全屏')
    b.setAttribute('aria-label',b.title)
  }

  private command(id:string) {
    if(!['weather','layers','snow','tags','exact','color'].includes(id))this.popup.close()
    switch(id){
      case 'home':case 'brand':case 'dismiss':case 'reset':this.home();break
      case 'cinema':this.cinemaMode();break
      case 'info':case 'library':case 'data':openDialog(id,this.world.atlas);break
      case 'modal-close':this.modal.close();break
      case 'screening':
      case 'showcase':
        this.modal.close()
        this.showcase(0)
        this.hint('轻点画面或按 Esc 退出展播')
        break
      case 'sequence':this.playSequence({order:this.panel.playOrder,index:0});break
      case 'loop':this.modal.close();this.followLoop(0);break
      case 'locator':this.journey.toggleLocator();break
      case 'vehicle':this.swapVehicle();break
      case 'board':case 'skis':this.switchGear(id);break
      case 'auto-gear':this.switchGear('auto');break
      case 'index':case 'clear':this.index();break
      case 'back':this.index(this.panel.category,true);break
      case 'ski':this.follow(this.lastRun);break
      case 'ride':this.follow(this.lastLift);break
      case 'follow':if(this.current)this.follow(itemKey(this.current));break
      case 'eye':case 'chase':this.switchEye(id==='eye');break
      case 'restart':this.seek(0);break
      case 'tour':this.view==='tour'?this.home():this.startTour(0);break
      case 'next':case 'prev':this.step(id==='next'?1:-1);break
      case 'spin':
        if(this.view!=='home'||!this.panel.el.hidden)this.home()
        this.interact()
        this.rig.spinning=!this.rig.spinning
        if(this.rig.spinning){this.playing=true;this.transport()}
        break
      case 'sound':void this.toggleSound();break
      case 'relay-prev':this.changeStation(-1);break
      case 'relay-next':this.changeStation(1);break
      case 'relay-play':case 'play':
        this.playing=!this.playing
        this.transport()
        // The normal HUD updates are throttled. Flush the final frame before
        // a paused visitor switches gear, copies a position or takes a photo.
        if(!this.playing)this.journey.update(this.traffic.hero,this.world.atlas.datum,
          this.view==='tour'?this.tourTime/resort.tour[this.shot].duration:null,true)
        break
      case 'speed':this.speed=speedSteps[(speedSteps.indexOf(this.speed)+1)%speedSteps.length];this.transport();break
      case 'weather':case 'layers':
        this.popup.show(id,this.world.day,this.air.snow,this.markers.enabled,this.lines.colored,this.traffic.exact)
        break
      case 'snow':case 'tags':case 'color':case 'exact':this.toggleSetting(id);break
      case 'full':void (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())
        .catch(()=>this.hint('此浏览器无法进入全屏'));break
      case 'copy':void this.share();break
      case 'moment':void this.share(true);break
      case 'north':this.interact();this.rig.north();break
      case 'in':case 'out':this.interact();this.rig.zoom(id==='in'?.68:1/.68);break
    }
  }

  private bind(){
    if(!document.fullscreenEnabled)button('full').hidden=true
    document.addEventListener('fullscreenchange',()=>this.fullscreenIcon())
    this.modal.addEventListener('click',e=>{
      if(e.target!==this.modal)return
      const b=this.modal.getBoundingClientRect()
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)this.modal.close()
    })
    document.addEventListener('click',e=>{
      const b=(e.target as Element).closest<HTMLButtonElement>('button')
      if(!b)return
      const data=b.dataset
      if(data.resort){
        const selected=data.resort===resort.id?resort:findResort(data.resort)
        this.modal.close()
        if(selected===resort)this.home()
        else location.assign('?'+keepLanguage(new URLSearchParams({resort:selected.id})))
      }
      if(data.action)this.command(data.action)
      if(data.timeChoice){this.setTime(data.timeChoice as TimeOfDay);this.popup.close(true)}
      if(data.shot!==undefined)this.startTour(Number(data.shot))
      if(data.landmark){
        if(this.cinema)this.cinemaMode()
        if(data.landmark==='summit'){
          this.mode('focus')
          const s=resort.summit
          this.rig.focus(s.point,s.radius,s.yaw)
        }else this.select(data.landmark)
      }
      if(data.level)this.index(data.level as Category)
      if(data.end!==undefined&&this.current)this.rig.view(this.current,Number(data.end))
    })
    document.addEventListener('pointerdown',e=>{
      const el=e.target as Element
      // Lock onto the actual person on pointer-down. They can travel a few
      // metres before a visitor lifts a finger, especially at 4× playback.
      this.pressed=el===this.canvas?this.subjectAt(e.clientX,e.clientY):null
      if(!el.closest('#popup,[data-action=layers],[data-action=weather]'))this.popup.close()
    })
    document.addEventListener('keydown',e=>{
      if(this.modal.open||e.metaKey||e.ctrlKey||e.altKey||e.target instanceof HTMLSelectElement)return
      if(e.key==='Escape'){
        if(this.cinema)this.cinemaMode()
        else if(this.popup.active)this.popup.close(true)
        else this.home()
        return
      }
      if(e.target instanceof HTMLInputElement || (e.key===' ' && (e.target as Element).closest('button,a')))return
      const key=e.key
      if(key.toLowerCase()==='h')this.cinemaMode()
      else if(key.toLowerCase()==='b'&&!e.repeat){
        const g=this.traffic.hero
        if(!(g instanceof Rider)&&this.view!=='show')return
        const board=g instanceof Rider?g.board:this.traffic.gear==='board'
        this.switchGear(e.shiftKey?'auto':board?'skis':'board')
      }
      else if(key.toLowerCase()==='m'&&this.view==='follow'&&!this.cinema)this.journey.toggleLocator()
      else if(key==='Home')this.home()
      else if(key===' ')this.command('play')
      else if(key==='+'||key==='=')this.command('in')
      else if(key==='-'||key==='_')this.command('out')
      else if(key.startsWith('Arrow')){
        this.interact()
        const x=key==='ArrowLeft'?-1:key==='ArrowRight'?1:0
        const y=key==='ArrowUp'?-1:key==='ArrowDown'?1:0
        if(e.shiftKey)this.rig.pan(-34*x,-34*y)
        else this.rig.orbit(.17*x,-.116*y)
      }else return
      e.preventDefault()
    })
  }

  resize(){ this.popup.position() }

  private subjectAt(x:number,y:number){
    if(this.cinema||this.lines.colored||this.view!=='home'&&this.view!=='detail')return null
    if(this.view==='home'&&!this.panel.el.hidden)return null
    return this.traffic.targets.at(x,y,this.rig)
  }

  pick(x:number,y:number){
    const guest=this.pressed
    this.pressed=null
    if(this.cinema){this.cinemaMode();return}
    if(this.view==='tour'||this.view==='follow')return
    if(guest&&(!(guest instanceof Carrier)||guest.progress<guest.lift.upEnd)){
      const target=guest instanceof Carrier?guest.lift:guest.run
      this.follow(itemKey(target),undefined,false,guest)
      return
    }
    const item=this.lines.hit(x,y,matchMedia('(pointer:coarse)').matches?15:9)
    if(item)this.select(itemKey(item))
    else if(!this.panel.el.hidden||this.view==='focus')this.home()
  }
  private tooltip(item:Item|null,x=0,y=0,guest?:Guest|null){
    const tip=$('#tip')
    tip.hidden=!item
    this.canvas.classList.toggle('hot',!!item)
    if(!item)return
    const verb=guest?tr(guest instanceof Rider?'跟滑':guest.cabin?'乘吊箱':'乘吊椅')+' · ':''
    tip.innerHTML=mark(itemLevel(item))+verb+escapeText(lineTitle(item))
    tip.style.transform=`translate(${Math.min(innerWidth-(guest?222:170),x+16)}px,${Math.max(9,y-42)}px)`
  }
  hover(x:number,y:number){
    if(this.view!=='home'&&this.view!=='detail'||this.rig.spinning||this.cinema)return
    const now=performance.now()
    if(x>0&&now-this.lastHover<42)return
    this.lastHover=now
    const guest=this.subjectAt(x,y)
    if(guest){
      this.lines.hover=''
      this.tooltip(guest instanceof Carrier?guest.lift:guest.run,x,y,guest)
      return
    }
    const item=x<0||this.view==='detail'?null:this.lines.hit(x,y,7)
    this.lines.hover=item?itemKey(item):''
    this.tooltip(item,x,y)
  }
  interact(){
    this.pressed=null
    if(this.view==='show')this.cinemaMode()
    this.tooltip(null)
    this.lines.hover=''
    if(this.view==='tour'){
      if(this.current && this.traffic.hero){
        this.mode('follow')
        this.journey.show(this.current,null,t=>this.seek(t))
        this.syncGear()
      } else this.mode('home')
    }
  }

  beforeDraw(sim:number){
    if(this.view==='show'){
      const chapter=resort.show[this.shot]
      this.tourTime+=sim
      if(this.tourTime>=chapter.duration){
        const next=this.relay?highlights.find(n=>n>this.shot):this.shot+1
        if(next===undefined)this.changeStation(1)
        else this.showcase(next)
      }
      else if(chapter.point)this.rig.goal.yaw+=sim*.129
    }else if(this.view==='tour'){
      const shot=resort.tour[this.shot]
      this.tourTime+=sim
      if(this.tourTime>=shot.duration)this.startTour(this.shot+1)
      else if(!shot.path)this.rig.goal.yaw+=sim*.107
    }
    const hero=this.traffic.hero
    const end=this.circuit?this.loopSteps[this.loopIndex][2]:1
    const atTop=hero instanceof Carrier&&hero.progress>=hero.lift.upEnd*end
    const atBottom=hero instanceof Rider&&(hero.lap!==this.legLap||hero.progress>=end)
    if((this.circuit||this.lineup)&&sim>0&&(atTop||atBottom))this.step(1)
    else if(hero instanceof Carrier&&atTop){
      const next=this.traffic.follow(hero.lift,.02,!hero.cabin)
      if(next)this.rig.follow(next)
    }
    this.sound.follow(this.traffic.hero,sim)
  }
  update(_dt:number,sim:number) {
    const labels=this.view==='home'&&this.markers.enabled&&(this.lines.colored||!!this.lines.category)
    this.markers.update(labels||this.cinema||!this.panel.el.hidden&&this.view==='home'||this.lines.hidden)
    this.numbers.update(labels&&(!this.cinema||this.keepNumbers),this.lines.category,this.lines.hover,this.cinema)
    this.lines.refresh()
    this.journey.update(this.traffic.hero,this.world.atlas.datum,this.view==='tour'?this.tourTime/resort.tour[this.shot].duration:null)
    this.air.update(sim,this.rig.camera,this.rig.current.radius,this.world.night.value)
    const exploring=String(this.rig.exploring&&this.view==='home'&&this.panel.el.hidden)
    if(document.body.dataset.exploring!==exploring)document.body.dataset.exploring=exploring
    const spin=button('spin')
    if(spin.getAttribute('aria-pressed')!==String(this.rig.spinning)){
      spin.setAttribute('aria-pressed',String(this.rig.spinning))
      spin.title=tr(this.rig.spinning?'停止旋转':'自动旋转')
      spin.setAttribute('aria-label',spin.title)
    }
  }
}
