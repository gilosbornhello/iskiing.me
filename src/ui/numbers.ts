import { Vector3 } from 'three'
import { isLift, itemKey, itemLevel, levels, resort, type Item, type Category } from '../data/resorts'
import { localize } from '../i18n/core'
import { lineTitle } from './labels'
import { Way,clamp } from '../scene/field'
import type { CameraRig } from '../scene/camera'
import { $ } from './chrome'
import { icon } from './icons'

const point=new Vector3()
const colors={easy:'#047452',intermediate:'#075bc7',advanced:'#132d46',lift:'#ae382e',park:'#b94315'}
type Exclusion=[number,number,number,number]
type Label={item:Item,el:HTMLButtonElement,line:Way,preferred:number,prior?:number}

/** Labels sit directly on the projected lines. When space is tight, preserve
 * a few legible numbers. Re-check alternate anchors as the visitor zooms. */
export class Numbers {
  private readonly root=document.createElement('div')
  private readonly rig:CameraRig
  private readonly tags:Label[]
  private readonly highlights=new Set(resort.highlights)
  private last=''
  private active=''

  constructor(items:Item[],rig:CameraRig,hot:(key:string)=>void) {
    this.rig=rig
    this.root.id='numbers'
    this.root.hidden=true
    $('#markers').after(this.root)
    this.tags=items.map(item=>{
      const id=itemKey(item)
      const el=document.createElement('button')
      el.dataset.landmark=id
      const level=itemLevel(item)
      const estimated=!isLift(item)&&item.source==='estimated'
      const label=lineTitle(item)
      const txt=(label.startsWith(item.id)?'':item.id+' ')+label+' · '+localize(levels[level].title)+(estimated?' · '+localize('走向推定'):'')
      el.setAttribute('aria-label',txt)
      el.title=txt
      el.style.setProperty('--key',colors[level])
      el.innerHTML=(isLift(item)?icon('cable',12):'')+item.id
      el.addEventListener('pointerenter',()=>hot(id))
      el.addEventListener('focus',()=>hot(id))
      el.addEventListener('pointerleave',()=>hot(''))
      el.addEventListener('blur',()=>hot(''))
      const line=new Way(isLift(item)?item.loop.slice(0,item.upSamples):item.points)
      this.root.append(el)
      return {item,el,line,preferred:resort.anchors?.[id]??.49}
    })
    // Short courses and the shared competition area have fewer usable anchors.
    this.tags.sort((a,b)=>a.line.length-b.line.length)
  }

  update(enabled:boolean,category:Category|null,hot:string,clean=false) {
    if(this.root.hidden===enabled)this.root.hidden=!enabled
    if(!enabled){this.last='';return}
    const camera=this.rig.camera
    const w=innerWidth,h=innerHeight
    const small=this.rig.small||this.rig.short
    const overview=(small||this.tags.length>320)&&this.rig.metersPerPixel>4.2&&(!category||category==='all')&&this.highlights.size>0
    // Ignore sub-pixel camera easing, especially on continental-scale areas.
    const key=[w,h,category,clean,overview,overview?hot:'',
      ...camera.projectionMatrix.elements.map(n=>n.toFixed(5)),
      ...camera.matrixWorld.elements.map((n,i)=>n.toFixed(i>=12?1:5))].join('|')
    if(this.active!==hot){
      for(const {item,el} of this.tags)el.classList.toggle('lit',itemKey(item)===hot)
      this.active=hot
    }
    if(key===this.last)return
    this.last=key
    const used:Exclusion[]=[]
    if(!clean) {
      const panel=this.rig.panelArea?.()
      if(panel)used.push([panel.left,panel.top,panel.right,panel.bottom])
      for(const name of ['.intro','.open-index','.side-tools','.bearing','.dock','.legend','.mast','.caption']){
        const el=$(name)
        if(!el||getComputedStyle(el).visibility==='hidden')continue
        const b=el.getBoundingClientRect()
        if(b.width>0&&b.height>0)used.push([b.left,b.top,b.right,b.bottom])
      }
    }
    const spacing=small?overview?11:6:6
    const row=small?19:21
    for(const tag of this.tags){
      const {item,line,preferred,el}=tag
      const relevant=(!category||category==='all'||itemLevel(item)===category)&&
        (!overview||this.highlights.has(itemKey(item))||itemKey(item)===hot)
      if(!relevant){if(!el.hidden)el.hidden=true;continue}
      const wide=(small?23:29)+(item.id.length>2?6:0)+(isLift(item)?8:0)
      // On long or overlapping segments search in both directions from the
      // visual centre. When moving a map, keep the last point if possible.
      const anchors=tag.prior===undefined?[]:[tag.prior]
      for(const delta of [0,-.085,.085,-.18,.18,-.29,.29,-.39,.39,.51,-.51,.62,-.62]){
        const t=clamp(preferred+delta,.065,.935)
        if(!anchors.includes(t))anchors.push(t)
      }
      let visible=false
      for(const f of anchors){
        const raw=line.get(line.length*f,point)
        const world=raw.toArray()
        point.project(camera)
        if(point.z<0||point.z>1)continue
        const x=Math.round((1+point.x)*w/2-wide/2),y=Math.round((1-point.y)*h/2-row/2)
        if(x<7||y<7||x+wide>w-7||y+row>h-8)continue
        if(used.some(([a,b,c,d])=>x<c+spacing&&x+wide>a-spacing&&y<d+spacing&&y+row>b-spacing))continue
        if(this.rig.isOccluded(world))continue
        used.push([x,y,x+wide,y+row])
        el.style.width=wide+'px'
        el.style.height=row+'px'
        el.style.translate=`${x}px ${y}px`
        tag.prior=f
        visible=true
        break
      }
      if(el.hidden===visible)el.hidden=!visible
      if(!visible)tag.prior=undefined
    }
  }
}
