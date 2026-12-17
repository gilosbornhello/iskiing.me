import type { Guest } from '../scene/traffic'
import { Carrier, Rider } from '../scene/motion'
import { itemLevel, isLift, keyOf, resort, type Item, type Atlas } from '../data/resorts'
import { $, action, button, mark } from './chrome'
import { icon } from './icons'
import type { Lineup } from '../data/lineup'
import { Locator } from './locator'

export const tour=resort.tour

export class Journey {
  readonly el=$('#follow')
  private progress?:HTMLInputElement
  private elevation?:HTMLElement
  private velocity?:HTMLElement
  private last=-Infinity
  private readonly atlas:Atlas
  private locator?:Locator
  private preferMap?:boolean
  private mapSetup?:()=>Locator

  constructor(atlas:Atlas) {
    this.atlas=atlas
    const option=new URLSearchParams(location.search).get('locator')
    if(option==='0'||option==='1')this.preferMap=option==='1'
  }

  get showingMap(){return !$('#local-map')?.hidden}

  toggleLocator(){
    if(!this.mapSetup)return
    this.preferMap=!!$('#local-map').hidden
    this.displayMap(this.preferMap)
  }

  private displayMap(open:boolean){
    const b=button('locator')
    const root=$('#local-map')
    root.hidden=!open
    b.setAttribute('aria-pressed',String(open))
    b.setAttribute('aria-controls',root.id)
    b.setAttribute('aria-label','路线位置图')
    b.title=(open?'收起':'展开')+'路线位置图 (M)'
    if(open&&this.mapSetup&&!this.locator)this.locator=this.mapSetup()
    this.last=-Infinity
  }

  close(){
    this.el.hidden=true
    this.el.replaceChildren()
    this.progress=undefined
    this.locator=this.mapSetup=undefined
  }

  show(item:Item|null,shot:number|null,onSeek:(v:number)=>void,circuit=false,lineup?:Lineup) {
    this.close()
    this.last=-Infinity
    this.el.hidden=false
    this.el.className='glass journey'
    const automatic=shot!==null
    const lift=item&&isLift(item)
    const mixed=!automatic&&lift&&item.type==='mixed'
    const heading=lineup?'连播 '+(lineup.index+1)+' / '+lineup.order.length:automatic?'自动巡游':circuit?(lift?'环游上山':'环游下滑'):lift?'搭乘索道':'跟随滑手'
    const label=automatic?tour[shot].title:item?keyOf(item):resort.summit.name
    this.el.innerHTML=`
      <div class="journey-head">
        <span>${icon(automatic?'video':lift?'cable':'skier',17)}${heading}</span>
        <div class="inline-tools">
          ${!automatic&&location.protocol!=='file:'?action('moment','复制跟拍链接','link','',16):''}
          ${action('cinema','隐藏控件观看','scan','',16)}
          ${action('prev','上一段','left','',16)}
          ${action('next','下一段','right','',16)}
          ${action('dismiss','回到全景','close','',18)}
        </div>
      </div>
      <div class="journey-path">
      <button class="journey-title" data-action="${automatic?'next':'index'}">
        ${item?mark(itemLevel(item)):''}${label} ${icon(automatic?'right':'down',15)}
      </button>
      ${mixed?`<button class="vehicle" data-action="vehicle">${icon('swap',14)}<span>换吊椅</span></button>`:''}
      </div>
      ${item&&!lift?'<div id="gear-slot"></div>':''}
      ${automatic?`<div class="tour-line">${tour.map((t,i)=>`<button data-shot="${i}" aria-label="${t.title}" class="${i===shot?'now':i<shot?'past':''}"><b></b></button>`).join('')}</div>`:
        `<div class="readout">
          <span>海拔 <strong id="altitude"></strong> m</span><i></i>
          <span>速度 <strong id="velocity"></strong> km/h</span>
        </div>
        <input id="journey-progress" type="range" min="0" max="1000" step="1" value="0" aria-label="调整行进位置">
        <div class="camera-modes" role="group" aria-label="镜头">
          <button data-action="chase" aria-pressed="true">${icon('cam',15)} 跟拍</button>
          <button data-action="eye" aria-pressed="false">${icon('eye',15)} 第一视角</button>
          ${action('restart',lift?'回到下站':'回到起点','reset','',16)}
          ${action('locator','路线位置图','map','',16)}
        </div>
        <div id="local-map" hidden></div>`}
    `
    if(!automatic&&item){
      const companion=circuit?(lift?this.atlas.routes.find(r=>r.id===resort.hero):
        this.atlas.lifts.find(l=>l.id===resort.lift)):undefined
      this.mapSetup=()=>new Locator($('#local-map'),this.atlas,item,companion,onSeek)
      this.displayMap(this.preferMap??(circuit||!!lineup))
      this.elevation=$('#altitude')
      this.velocity=$('#velocity')
      this.progress=$<HTMLInputElement>('#journey-progress')
      this.progress.oninput=()=>onSeek(this.progress!.valueAsNumber/1000)
    }
  }

  update(guest:Guest|null,datum:number,touring:number|null,immediate=false) {
    if(this.el.hidden)return
    const now=performance.now()
    if(!immediate&&now-this.last<65)return
    this.last=now
    if(touring!==null){
      this.el.style.setProperty('--tour',(touring*100).toFixed(2)+'%')
      return
    }
    if(!guest||!this.progress)return
    const t=guest instanceof Carrier?guest.fraction:guest.progress
    this.locator?.update(guest,t)
    if(guest instanceof Carrier&&guest.lift.type==='mixed'){
      const swap=button('vehicle')
      const current=guest.cabin?'吊箱':'吊椅'
      if(swap&&swap.dataset.current!==current){
        const target=guest.cabin?'吊椅':'吊箱'
        swap.dataset.current=current
        swap.title='当前'+current+'，切换至'+target
        swap.setAttribute('aria-label','换'+target+'，当前乘坐'+current)
        swap.querySelector('span')!.textContent='换'+target
      }
    }
    const percent=Math.round(t*1000)
    if(!this.progress.matches(':active'))this.progress.value=String(percent)
    this.progress.style.setProperty('--played',percent/10+'%')
    this.elevation!.textContent=Math.round(guest.pos.y+datum).toLocaleString('en-US')
    const speed=guest instanceof Rider?guest.measuredSpeed:guest.speed
    this.velocity!.textContent=String(Math.round(speed*3.6))
  }
}
