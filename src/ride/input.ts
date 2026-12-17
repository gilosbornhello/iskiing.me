import { clamp } from '../scene/field'
import type { Steering } from './types'

export type RideCommand=(command:string,value?:string)=>void
interface Contact {
  kind:string
  node:HTMLElement
  x:number
  y:number
  startX:number
  startY:number
  dx:number
  dy:number
  radius:number
  drive:number
  moved:boolean
}

const keyCommands:Record<string,string>={
  Space:'jump', KeyG:'grab', KeyX:'spin', KeyF:'flip', KeyB:'swap', KeyT:'trick',
  KeyC:'cycle', KeyV:'cameras', KeyZ:'replay', KeyM:'mode', KeyH:'clean', KeyP:'cruise',
  KeyJ:'trail', KeyR:'segments',
  KeyK:'cruise', KeyQ:'left', KeyE:'right', KeyN:'sound', KeyL:'rate',
  Enter:'start', Escape:'pause', Slash:'help',
}
const axes=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD']

/** Each pointer owns one independent contact until release, including when
 * a webview cancels a gesture, rotates the screen or loses focus. */
export class RideInput {
  readonly value:Steering={push:0,brake:0,turn:0}
  private readonly keys=new Set<string>()
  private readonly contacts=new Map<number,Contact>()
  private readonly root:HTMLElement
  private readonly stage:HTMLCanvasElement
  private readonly command:RideCommand
  private readonly holds:HTMLElement[]
  private readonly stick:HTMLElement
  private lastTouch=0
  private pinch=0

  constructor(root:HTMLElement,stage:HTMLCanvasElement,command:RideCommand) {
    this.root=root
    this.stage=stage
    this.command=command
    this.holds=[...root.querySelectorAll<HTMLElement>('[data-hold]')]
    this.stick=root.querySelector<HTMLElement>('.rd-knob')!
    for (const el of [stage,...this.holds]) {
      el.addEventListener('pointerdown',this.down)
      el.addEventListener('lostpointercapture',this.up)
      el.addEventListener('contextmenu',e=>e.preventDefault())
    }
    window.addEventListener('pointermove',this.move,{passive:false})
    window.addEventListener('pointerup',this.up)
    window.addEventListener('pointercancel',this.up)
    window.addEventListener('keydown',this.keydown)
    window.addEventListener('keyup',this.keyup)
    window.addEventListener('blur',()=>this.reset())
    stage.addEventListener('wheel',e=>{
      if (root.dataset.menu) return
      e.preventDefault()
      command('zoom',String(Math.exp(clamp(e.deltaY*.0016,-.35,.35))))
    },{passive:false})
    root.addEventListener('click',e=>{
      const target=(e.target as Element).closest<HTMLElement>('[data-do],[data-hold]')
      if (!target || target.matches(':disabled')) return
      const {do:action,value,hold}=target.dataset
      if (action) {
        command(action,value)
        if (e.detail>0 && !root.dataset.menu) stage.focus({preventScroll:true})
      }
      else if (hold && e.detail===0 && performance.now()-this.lastTouch>350) {
        command(hold==='jump'?'jump':'start')
      }
    })
  }

  reset() {
    const captured=[...this.contacts]
    this.contacts.clear()
    this.keys.clear()
    this.pinch=0
    for (const [id,{node}] of captured) {
      if (node.hasPointerCapture?.(id)) node.releasePointerCapture(id)
    }
    this.sync()
  }

  private keydown=(event:KeyboardEvent)=>{
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
    const target=event.target as HTMLElement
    if (target.closest?.('select,textarea,input,[contenteditable=true]') &&
      !(target.matches('input[data-replay]') && ['KeyZ','Escape','KeyH','KeyC'].includes(event.code))) return
    if (this.root.dataset.menu) {
      if (event.code==='Escape' && !event.repeat) {
        event.preventDefault()
        this.command('close')
      }
      if (this.root.dataset.menu==='pause' && !event.repeat && ['KeyM','KeyJ','KeyR','KeyZ','KeyV','KeyT'].includes(event.code)) {
        event.preventDefault()
        this.command(keyCommands[event.code])
      }
      return
    }
    if ((event.code==='Enter'||event.code==='Space') && target.closest?.('button,a')) return
    const code=event.code
    if (axes.includes(code)) {
      event.preventDefault()
      if (event.repeat || this.keys.has(code)) return
      this.keys.add(code)
      this.sync()
      this.command('move')
    } else if (/^Digit[1-7]$/.test(code)) {
      event.preventDefault()
      if (!event.repeat) this.command('camera',String(Number(code.slice(-1))-1))
    } else if (code in keyCommands) {
      event.preventDefault()
      if (!event.repeat) this.command(keyCommands[code])
    }
  }
  private keyup=(event:KeyboardEvent)=>{
    if (this.keys.delete(event.code)) this.sync()
  }

  private down=(e:PointerEvent)=>{
    if (this.root.dataset.menu || (e.button!==0 && e.button!==2)) return
    e.preventDefault()
    this.lastTouch=performance.now()
    const node=e.currentTarget as HTMLElement
    const kind=node.dataset.hold ?? (e.button===2 || e.shiftKey || this.root.dataset.lift==='true' ||
      this.root.dataset.phase==='replay'?'orbit':'surface')
    const stick=kind==='stick'
    const box=node.getBoundingClientRect()
    const x=stick?box.left+box.width/2:e.clientX
    const y=stick?box.top+box.height/2:e.clientY
    const c:Contact={node,kind,x,y,startX:x,startY:y,dx:0,dy:0,
      radius:stick?Math.max(24,box.width*.33):clamp(innerWidth*.117,56,128),
      drive:kind==='push'?1:kind==='brake'?-1:0,moved:false}
    this.contacts.set(e.pointerId,c)
    try { node.setPointerCapture(e.pointerId) } catch { /* window listeners still release */ }
    this.stage.focus({preventScroll:true})
    if (node===this.stage) {
      const surfaces=[...this.contacts.values()].filter(p=>p.node===this.stage)
      if (surfaces.length===2) {
        const [a,b]=surfaces
        this.pinch=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
        for (const p of surfaces) { p.kind='pinch'; p.dx=p.dy=0; p.moved=true }
      }
    }
    if (stick) this.axes(c,e)
    this.sync()
    if (kind==='jump') this.command('jump')
    else if (node!==this.stage) this.command('move')
  }

  private axes(c:Contact,e:PointerEvent) {
    const dx=e.clientX-c.startX, dy=c.startY-e.clientY
    const scale=1/Math.max(c.radius,Math.hypot(dx,dy))
    const axis=(v:number)=>Math.sign(v)*clamp((Math.abs(v)-.088)/.85)
    c.dx=axis(dx*scale)
    c.dy=axis(dy*scale)
  }

  private move=(e:PointerEvent)=>{
    const c=this.contacts.get(e.pointerId)
    if (!c) return
    if (e.cancelable) e.preventDefault()
    const dx=e.clientX-c.x
    c.x=e.clientX
    c.y=e.clientY
    c.moved ||= Math.hypot(c.x-c.startX,c.y-c.startY)>7
    if (c.kind==='surface'||c.kind==='stick') {
      this.axes(c,e)
      if (c.moved) this.command('steer')
    } else if (c.kind==='orbit') {
      this.command('orbit',String(dx*.007))
    } else if (c.kind==='pinch') {
      const pair=[...this.contacts.values()].filter(p=>p.kind==='pinch')
      if (pair.length===2) {
        const length=Math.max(1,Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y))
        this.command('zoom',String(clamp(this.pinch/length,.72,1.38)))
        this.pinch=length
      }
    } else if (c.kind==='push'||c.kind==='brake') {
      const slide=c.y-c.startY
      c.drive=slide>36?-1:slide< -36?1:c.kind==='push'?1:-1
    }
    this.sync()
  }

  private up=(e:PointerEvent)=>{
    const c=this.contacts.get(e.pointerId)
    if (!c) return
    this.contacts.delete(e.pointerId)
    this.sync()
    if (e.type==='pointerup' && c.node===this.stage && !c.moved && e.button===0) this.command('tap')
  }

  private sync() {
    const k=this.keys
    const bit=(a:string,b:string)=>Number(k.has(a)||k.has(b))
    let turn=bit('ArrowRight','KeyD')-bit('ArrowLeft','KeyA')
    let push=bit('ArrowUp','KeyW'), brake=bit('ArrowDown','KeyS'), jump=false
    for (const p of this.contacts.values()) {
      if (Math.abs(p.dx)>Math.abs(turn)) turn=p.dx
      push=Math.max(push,p.dy,p.drive)
      brake=Math.max(brake,-p.dy,-p.drive)
      if (p.kind==='jump') jump=true
    }
    this.value.push=brake>.12?0:push
    this.value.brake=brake
    this.value.turn=turn
    for (const el of this.holds) {
      const h=el.dataset.hold
      const on=h==='jump'?jump:h==='push'?this.value.push>.15:h==='brake'?brake>.15:
        Math.abs(turn)>.1 || Math.abs(push-brake)>.1
      el.classList.toggle('is-on',on)
    }
    this.stick.style.transform='translate('+turn*70+'%, '+(brake-this.value.push)*70+'%)'
  }
}
