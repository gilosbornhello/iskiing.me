import { Vector3 } from 'three'
import { resort, isLift, type Item } from '../data/resorts'
import { localize } from '../i18n/core'
import { lineTitle } from './labels'
import { icon } from './icons'
import { $ } from './chrome'
import type { CameraRig } from '../scene/camera'

const v=new Vector3()
interface Pin {
  element:HTMLButtonElement
  position:readonly number[]
  priority:number
  offset:number
  width:number
}

export class Markers {
  enabled=true
  private pins:Pin[]=[]
  private detail:Item|null=null
  private sector=0
  private readonly wrap=$('#markers')
  private readonly rig:CameraRig
  private readonly needle=$('#needle')
  private readonly scale=$('#scale')
  private lastDistance=0

  constructor(rig:CameraRig) {
    this.rig=rig
    this.set(null,true)
  }
  viewSector(n:number) {
    this.sector=n
    this.set(null,true)
  }
  set(item:Item|null,force=false){
    if(!force&&item===this.detail)return
    this.detail=item
    this.wrap.replaceChildren()
    this.pins=[]
    if(item){
      const pts=isLift(item)?item.loop:item.points
      const index=isLift(item)?item.upSamples-1:pts.length-1
      this.pin(pts[0],localize(isLift(item)?'下站':'起点'),'',0,31)
      this.pin(pts[index],localize(isLift(item)?'上站':'终点'),'',1,31)
    }else{
      const landmarks=resort.sectors?.[this.sector-1]?.landmarks??resort.landmarks
      landmarks.forEach((m,i)=>{
        const el=this.pin(m.position,`<i>${icon(m.icon,15)}</i>`,m.id,i,[51,38,43,37][i]??37)
        const label=document.createElement('em')
        label.textContent=localize(m.title)
        el.title=label.textContent
        el.firstChild!.appendChild(label)
        if(m.subtitle){
          const sub=document.createElement('small')
          sub.textContent=localize(m.subtitle)
          el.firstChild!.appendChild(sub)
        }
      })
    }
  }

  private pin(position:readonly number[],text:string,id:string,priority:number,offset:number){
    const el=document.createElement('button')
    el.className='pin pin-'+(id||'edge')
    el.innerHTML=`<span>${text}</span><b></b>`
    if(id) el.dataset.landmark=id
    else {
      el.setAttribute('aria-label',lineTitle(this.detail!)+' · '+text)
      el.dataset.end=String(priority)
    }
    this.wrap.append(el)
    this.pins.push({element:el,position,priority,offset,width:0})
    return el
  }

  private layoutSize=''
  update(hide:boolean){
    const rig=this.rig
    const a=(90+rig.current.yaw*180/Math.PI)%360
    this.needle.setAttribute('transform',`rotate(${a.toFixed(2)} 24 24)`)
    this.needle.querySelector('text')?.setAttribute('transform',`rotate(${-a.toFixed(1)} 24 9.3)`)
    const m=rig.metersPerPixel
    if(Math.abs(m-this.lastDistance)>Math.max(.0007,m*.007)){
      this.lastDistance=m
      const pow=10**Math.floor(Math.log10(95*m))
      const size=(95*m/pow>=5?5:95*m/pow>=2?2:1)*pow
      this.scale.style.width=Math.min(120,size/m)+'px'
      this.scale.innerHTML=`<span>${size>=1000?size/1000+' km':size>=1?size+' m':Math.round(size*100)+' cm'}</span>`
    }
    this.wrap.hidden=hide||(!this.detail&&!this.enabled)
    if(this.wrap.hidden)return
    // Measure once after building pins or changing breakpoints. Hidden pins
    // have no layout box, so unhide and read all widths in separate batches.
    const size=innerWidth+':'+innerHeight+':'+document.fonts?.status
    if(this.layoutSize!==size || this.pins.some(p=>!p.width)){
      for(const pin of this.pins)pin.element.hidden=false
      for(const pin of this.pins)pin.width=pin.element.offsetWidth
      this.layoutSize=size
    }
    const used:number[][]=[]
    const panel=this.detail?rig.panelArea?.():undefined
    for(const p of this.pins){
      const {element,position}=p
      rig.project(position,v)
      const x=(v.x+1)*innerWidth/2
      const y=(1-v.y)*innerHeight/2
      const offset=rig.small?Math.round(p.offset*.63):p.offset
      const w=p.width+3
      const low=y-offset
      const top=low-(rig.small?25:32)
      const left=x-w*.5
      const blocked=used.some(b=>left<b[2]+5&&left+w>b[0]-5&&top<b[3]+7&&low>b[1]-7)
      const inPanel=panel&&left<panel.right+5&&y>panel.top-4&&top<panel.bottom+3
      const underTools=left+w>innerWidth-(rig.small?68:85)&&(rig.small&&!rig.short?
        (y>innerHeight-264||top<196):Math.abs(innerHeight*.5-low)<(rig.short?124:154))
      const shouldHide=underTools||v.z<0||v.z>1||blocked||inPanel||left<4||left+w>innerWidth-6||top<(rig.short?48:rig.small?58:74)||
        y>innerHeight-(rig.short?62:rig.small?131:94)||(!this.detail&&rig.current.radius<360)||
        (!this.detail&&rig.small&&p.priority===3&&innerWidth<355)||
        (!this.detail&&left<(rig.small?204:324)&&top<(rig.small?230:innerHeight*.165+212))||
        rig.isOccluded(position)
      element.hidden=!!shouldHide
      if(element.hidden) continue
      element.style.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`
      element.style.setProperty('--stem',offset+'px')
      used.push([left,top,left+w,y])
    }
  }
}
