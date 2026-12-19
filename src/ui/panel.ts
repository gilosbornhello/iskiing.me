import { resort, itemKey, itemLevel, isLift, levels, quality, liftType, type Category,
  type Item, type Level, type Vector } from '../data/resorts'
import { $, action, mark } from './chrome'
import { icon } from './icons'
import { Way, clamp } from '../scene/field'
import { groups, matching } from '../data/lineup'
import { lang, t as tr } from '../i18n/core'
import { display, lineTitle, escapeText, searchKey, fold, trailNote } from './labels'

const categories:Category[]=['all',...groups]
const fmt=(d:number)=>Math.round(d).toLocaleString('en-US')

function profile(raw:Vector[],datum:number,color:string) {
  const elevation=raw.map(p=>p[1]+datum)
  let total=0
  const distances=elevation.map((_,i)=>{
    if(i) total+=Math.hypot(raw[i][0]-raw[i-1][0],raw[i][2]-raw[i-1][2])
    return total
  })
  const low=Math.min(...elevation), range=Math.max(...elevation)-low
  const series=elevation.map((h,i)=>[270*distances[i]/total+5,68-60*(h-low)/Math.max(.1,range)])
  const curve=series.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ')
  const from=fmt(elevation[0]),to=fmt(elevation.at(-1)!)
  return `<div class="profile">
    <div class="profile-ends" dir="ltr"><span>${from} m</span><span>${to} m</span></div>
    <svg viewBox="0 0 280 77" preserveAspectRatio="none" direction="ltr" aria-label="${tr('海拔从 {from} 米到 {to} 米',{from,to})}" role="img">
      <defs><linearGradient id="fade-alt" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".24"/><stop offset="1" stop-color="${color}" stop-opacity=".025"/></linearGradient></defs>
      <path d="M5 8H275 M5 38H275 M5 68H275" stroke="#668098" opacity=".3" stroke-width=".8" stroke-dasharray="3 4"/>
      <polygon fill="url(#fade-alt)" points="5,75 ${curve} 275,75"/>
      <polyline points="${curve}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      <g id="scrub-marker" visibility="hidden">
        <path d="M0 0 V72" stroke="${color}" stroke-dasharray="2 2" stroke-width="1.6" opacity=".8" />
        <circle cy="0" r="4.3" fill="${color}" stroke="#fff" stroke-width="1.6" />
      </g>
      ${[series[0],series.at(-1)!].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4" fill="${color}" stroke="white" stroke-width="1.5"/>`).join('')}
    </svg>
    <input type="range" dir="ltr" id="scrub" aria-label="沿路线移动观察点" min="0" max="1000" value="0">
    <div class="ends" dir="ltr"><span>起点</span><span id="scrub-readout">拖动查看沿途</span><span>终点</span></div>
  </div>`
}

function detail(item:Item,datum:number) {
  const lift=isLift(item)
  const level=itemLevel(item)
  const color=levels[level].color
  const park=level==='park'
  const points=lift?item.loop.slice(0,item.upSamples):item.points
  const stats=lift?[
    [item.flight?'模拟航程':'资料长度',fmt(item.length!)+' m'],
    [item.flight?'爬升高度':'站间落差',item.drop?item.drop+' m':tr('约 {n} m',{n:fmt(points.at(-1)![1]-points[0][1])})],
    resort.id==='yunding'?['座位',lang==='zh'?item.seats+' 人':String(item.seats)]:['模拟速度',item.cabinSpeed.toFixed(1)+' m/s'],
  ]:[
    ['模型长度',fmt(item.modelLength)+' m'],['模型落差',fmt(item.top-item.bottom)+' m'],
    ...(resort.id!=='yunding'?[['模拟宽度',fmt(item.corridor)+' m']]:item.width?[[park?'场地宽度':'参考宽度',item.width+' m']]:[['分区',item.id.replace(/[A-Z]+$/,'')+(lang==='zh'?' 区':'')]]),
  ]
  if(!lift&&!item.width&&(park||item.source==='practice'))stats.splice(2,1)
  const detailLine=lift?liftType(item):park?(item.length?tr('赛时参考长度 {n} m',{n:fmt(item.length)})+(item.angle?' · '+item.angle+'°':''):'比赛场地模拟'):item.source==='practice'?'地图补充 · 雪包练习坡':tr('资料长度 {n} m',{n:fmt(item.length!)})+(item.angle?' · '+tr('参考坡度 {angle}°',{angle:item.angle}):'')
  return `<div class="panel-head">
      <button class="back" data-action="back">${icon('left',18)}雪道索引</button>
      <div class="inline-tools">${action('copy',location.protocol==='file:'?'复制线路名称':'复制线路链接','copy','',17)}${action('dismiss','关闭详情','close')}</div>
    </div>
    <div class="detail-title">
      <p>${mark(level)}${lift&&item.flight?'直升机':levels[level].title}${park||lift?'':'道'}<span>·</span>${lift?(item.flight?'模拟飞行':resort.id==='yunding'?'主索道':'上山线'):resort.simulation?'模拟滑线':quality[item.source]}</p>
      <h2>${escapeText(lineTitle(item))}</h2>
    </div>
    <div class="detail-numbers">${stats.map(([title,value])=>`<div><small>${title}</small><strong>${value}</strong></div>`).join('')}</div>
    ${profile(points,datum,color)}
    <div class="detail-copy">
      <p>${detailLine}</p>
      <p>${lift?(item.flight?'航线和起降点均为游戏模拟，请勿用于导航。':resort.id==='yunding'?'按资料吊具数双向循环，运行速度为模拟值。':'上山线路来自公开地图，吊具数量、站房和运行速度均为模拟。'):escapeText(trailNote(item.note||'公开线形经地形拟合，起止点和资料长度可能不同。'))}</p>
    </div>
    <div class="actions"><button class="primary" data-action="follow">${icon(lift?'cable':'skier',20)}${lift?(item.flight?'乘直升机':item.surface?'地面上山':'搭乘索道'):'跟随滑手'}${icon('arrow',17)}</button></div>`
}

function listRow(r:Item){
  const level=itemLevel(r)
  const label=isLift(r)?(r.label||(r.type==='mixed'?'混合式':r.seats+' 人吊椅')):
    r.source==='partial'?'连接段':r.source==='estimated'?'推定':fmt(r.modelLength)+' m'
  const id=!isLift(r)&&r.source==='practice'?'练习':r.id
  return `<button class="result" data-item="${itemKey(r)}">
    <span>${mark(level)}<strong>${id}</strong></span>
    <b>${display(r.name)}</b><small>${display(label)}</small>${icon('right',14)}</button>`
}

export class Panel {
  readonly el=$('#peek')
  private readonly items:Item[]
  private readonly datum:number
  category:Category='all'
  playOrder:string[]=[]
  private query=''
  private scroll=0
  private lastItem=''
  private indexed=false
  private previouslyFocused:HTMLElement|null=null
  private dragging=false
  private readonly select:(key:string)=>void
  private readonly filter:(level:Category)=>void
  private readonly view:(t:number)=>void
  private readonly hover:(key:string)=>void

  constructor(items:Item[],datum:number,onSelect:(key:string)=>void,filter:(k:Category)=>void,
    onView:(t:number)=>void,onHover:(k:string)=>void) {
    this.items=items
    this.datum=datum
    this.select=onSelect
    this.filter=filter
    this.view=onView
    this.hover=onHover
    this.el.addEventListener('click',e=>{
      const target=(e.target as Element).closest<HTMLButtonElement>('button')
      if(target?.dataset.item)this.select(target.dataset.item)
      if(target?.dataset.category){
        this.category=target.dataset.category as Category
        this.filter(this.category)
        this.scroll=0
        this.drawList()
      }
    })
    this.el.addEventListener('pointerover',e=>{
      const target=(e.target as Element).closest<HTMLButtonElement>('.result')
      this.hover(target?.dataset.item||'')
    })
    this.el.addEventListener('pointerleave',()=>this.hover(''))
  }

  private reveal(view:'index'|'detail'){
    if(this.el.hidden) this.previouslyFocused=document.activeElement as HTMLElement
    this.el.hidden=false
    this.el.className='glass '+view
    document.body.dataset.panel='true'
    this.indexed=view==='index'
  }

  index(category:Category='all',restore=false) {
    const keyboard=!!document.activeElement?.matches(':focus-visible')
    this.reveal('index')
    this.category=category
    if(!restore){this.query='';this.scroll=0}
    this.el.innerHTML=`<div class="panel-head">
      <h2>雪道索引</h2>
      <button class="sequence-start" data-action="sequence" title="按当前顺序逐条完整跟拍">${icon('play',13)}<span></span></button>
      <a class="sheet-access" href="?view=plan&amp;resort=${resort.id}">${icon('map',15)}平面图</a>${action('dismiss','关闭索引','close')}
      </div>
      <label class="lookup">${icon('search',17)}<input type="search" aria-label="搜索雪道、场地或索道" placeholder="输入编号或名称" autocomplete="off"></label>
      <div class="category-row" role="group" aria-label="筛选类别">
        ${categories.filter(k=>k==='all'||this.items.some(item=>itemLevel(item)===k)).map(k=>`<button data-category="${k}">${k==='all'?'全部':k==='park'?'竞技':levels[k].title}</button>`).join('')}
      </div>
      <div id="matches" tabindex="0" role="region" aria-label="匹配的线路"></div>`
    const input=$<HTMLInputElement>('.lookup input')
    input.value=this.query
    input.addEventListener('input',()=>{
      this.query=input.value
      this.scroll=0
      this.drawList()
    })
    this.drawList()
    if(!matchMedia('(pointer:coarse)').matches&&keyboard){
      const prev=restore?this.el.querySelector<HTMLButtonElement>('[data-item="'+this.lastItem+'"]'):null
      if(prev)prev.focus({preventScroll:true})
      else input.focus()
    }
  }

  private drawList(){
    const selected=this.category
    const q=lang==='zh'?'':fold(this.query)
    const found=q?matching(this.items,selected).filter(item=>searchKey(item).includes(q)):matching(this.items,selected,this.query)
    this.playOrder=found.map(itemKey)
    const play=this.el.querySelector<HTMLButtonElement>('.sequence-start')!
    play.hidden=!found.length
    play.querySelector('span')!.textContent=tr('连播 {n}',{n:found.length})
    play.setAttribute('aria-label',tr('连播 {n} 条线路',{n:found.length}))
    this.el.querySelectorAll<HTMLButtonElement>('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===selected)))
    const list=$('#matches')
    list.innerHTML=categories.slice(1).map(k=>{
      const level=k as Level
      if(selected!=='all'&&level!==selected)return ''
      const rows=found.filter(r=>itemLevel(r)===level)
      const practice=rows.filter(r=>!isLift(r)&&r.source==='practice')
      const named=rows.filter(r=>!practice.includes(r))
      const block=(title:string,list:Item[])=>list.length?`<h3>${title}<span>${list.length}</span></h3>${list.map(listRow).join('')}`:''
      return block((level==='park'?'竞技路线':levels[level].title)+(['lift','park'].includes(level)?'':'雪道'),named)+block('无编号练习坡',practice)
    }).join('')||`<div class="empty">${icon('search',30)}<p>没有匹配的线路</p><button data-action="clear">清除筛选</button></div>`
    list.scrollTop=this.scroll
    this.hover('')
  }

  show(item:Item) {
    const keyboard=!!document.activeElement?.matches(':focus-visible')
    if(this.indexed)this.scroll=$('#matches').scrollTop
    this.lastItem=itemKey(item)
    this.reveal('detail')
    this.el.innerHTML=detail(item,this.datum)
    const slider=$<HTMLInputElement>('#scrub')
    const points=isLift(item)?item.loop.slice(0,item.upSamples):item.points
    const way=new Way(points)
    const low=Math.min(...points.map(v=>v[1])),high=Math.max(...points.map(v=>v[1]))
    const marker=this.el.querySelector<SVGGElement>('#scrub-marker')!
    const dot=marker.querySelector('circle')!
    const readout=$('#scrub-readout')
    slider.addEventListener('input',()=>{
      this.dragging=true
      const t=clamp(slider.valueAsNumber/1000),y=way.get(t*way.length).y
      marker.setAttribute('transform','translate('+(5+t*270)+' 0)')
      dot.setAttribute('cy',String(68-60*(y-low)/Math.max(.1,high-low)))
      marker.setAttribute('visibility','visible')
      const text=Math.round(t*100)+'% · '+fmt(y+this.datum)+' m'
      readout.textContent=text
      slider.setAttribute('aria-valuetext',text)
      this.view(t)
    })
    slider.addEventListener('change',()=>this.dragging=false)
    this.el.scrollTop=0
    if(keyboard)this.el.querySelector<HTMLButtonElement>('.primary')?.focus({preventScroll:true})

  }
  close() {
    if(this.el.hidden)return
    this.dragging=false
    this.indexed=false
    const restoreFocus=this.el.contains(document.activeElement)
    this.el.hidden=true
    this.el.replaceChildren()
    document.body.dataset.panel='false'
    if(restoreFocus)this.previouslyFocused?.focus({preventScroll:true})
    this.hover('')
  }
  get busy(){return this.dragging}
}
