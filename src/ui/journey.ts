import type { Guest } from '../scene/traffic'
import { Carrier, Rider } from '../scene/motion'
import { itemLevel, isLift, resort, type CircuitLeg, type Item, type Atlas } from '../data/resorts'
import { t as tr, localize } from '../i18n/core'
import { lineTitle, escapeText } from './labels'
import { $, action, button, mark } from './chrome'
import { icon } from './icons'
import type { Lineup } from '../data/lineup'
import { Locator } from './locator'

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
    b.setAttribute('aria-label',tr('路线位置图'))
    b.title=tr(open?'收起路线位置图 (M)':'展开路线位置图 (M)')
    if(open&&this.mapSetup&&!this.locator)this.locator=this.mapSetup()
    this.last=-Infinity
  }

  close(){
    this.el.hidden=true
    this.el.replaceChildren()
    this.progress=undefined
    this.locator=this.mapSetup=undefined
  }

  show(item:Item|null,shot:number|null,onSeek:(v:number)=>void,circuit?:{leg:CircuitLeg;index:number;count:number;next?:Item},lineup?:Lineup) {
    this.close()
    this.last=-Infinity
    this.el.hidden=false
    this.el.className='glass journey'
    const automatic=shot!==null
    const lift=item&&isLift(item)
    const mixed=!automatic&&lift&&item.type==='mixed'
    const step=circuit&&circuit.count>2?' '+(circuit.index+1)+'/'+circuit.count:''
    const heading=lineup?tr('连播 {n} / {count}',{n:lineup.index+1,count:lineup.order.length}):automatic?tr('自动巡游'):circuit?tr(lift?'环游上山':'环游下滑')+step:lift?tr(item.flight?'直升机飞行':item.surface?'乘坐拖牵':'搭乘索道'):tr('跟随滑手')
    const label=automatic?localize(resort.tour[shot].title):item?lineTitle(item):localize(resort.summit.name)
    this.el.innerHTML=`
      <div class="journey-controls">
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
        ${item?mark(itemLevel(item)):''}${escapeText(label)} ${icon(automatic?'right':'down',15)}
      </button>
      ${mixed?`<button class="vehicle" data-action="vehicle">${icon('swap',14)}<span>换吊椅</span></button>`:''}
      </div>
      ${item&&!lift?'<div id="gear-slot"></div>':''}
      ${automatic?`<div class="tour-line">${resort.tour.map((t,i)=>`<button data-shot="${i}" aria-label="${escapeText(localize(t.title))}" class="${i===shot?'now':i<shot?'past':''}"><b></b></button>`).join('')}</div>`:
        `<div class="readout">
          <span>海拔 <strong id="altitude"></strong> m</span><i></i>
          <span>速度 <strong id="velocity"></strong> km/h</span>
        </div>
        <input id="journey-progress" dir="ltr" type="range" min="0" max="1000" step="1" value="0" aria-label="调整行进位置">
        <div class="camera-modes" role="group" aria-label="镜头">
          <button data-action="chase" aria-pressed="true">${icon('cam',15)} 跟拍</button>
          <button data-action="eye" aria-pressed="false">${icon('eye',15)} 第一视角</button>
          ${action('restart',lift?'回到下站':'回到起点','reset','',16)}
          ${action('locator','路线位置图','map','',16)}
        </div>`}
      </div>
      ${automatic?'':'<div id="local-map" hidden></div>'}
    `
    if(!automatic&&item){
      const companion=circuit?.next
      this.mapSetup=()=>new Locator($('#local-map'),this.atlas,item,companion,onSeek)
      this.displayMap(this.preferMap??(!!circuit||!!lineup))
      this.elevation=$('#altitude')
      this.velocity=$('#velocity')
      this.progress=$<HTMLInputElement>('#journey-progress')
      if(circuit){
        this.progress.min=String(Math.floor(circuit.leg[1]*1000))
        this.progress.max=String(Math.ceil(circuit.leg[2]*1000))
      }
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
        const values={current:tr(current),target:tr(target)}
        swap.title=tr('当前{current}，切换至{target}',values)
        swap.setAttribute('aria-label',tr('换{target}，当前乘坐{current}',values))
        swap.querySelector('span')!.textContent=tr(guest.cabin?'换吊椅':'换吊箱')
      }
    }
    const percent=Math.round(t*1000)
    if(!this.progress.matches(':active'))this.progress.value=String(percent)
    const min=Number(this.progress.min),max=Number(this.progress.max)
    this.progress.style.setProperty('--played',Math.min(100,Math.max(0,(percent-min)*100/(max-min)))+'%')
    this.elevation!.textContent=Math.round(guest.pos.y+datum).toLocaleString('en-US')
    const speed=guest instanceof Rider?guest.measuredSpeed:guest.speed
    this.velocity!.textContent=String(Math.round(speed*3.6))
  }
}
