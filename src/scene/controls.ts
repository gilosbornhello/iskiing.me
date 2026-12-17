import type { CameraRig } from './camera'
import { clamp } from './field'
interface Point {x:number; y:number}
const gap = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y)

export function controls(canvas:HTMLCanvasElement, rig:CameraRig, click:(x:number,y:number)=>void,
  interact:()=>void, hover:(x:number,y:number)=>void) {
  const pointers=new Map<number,Point>()
  let origin:Point|null=null
  let moved=false, pan=false, lastTap=0
  const read=(e:PointerEvent)=>({x:e.clientX,y:e.clientY})
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,read(e))
    origin=read(e)
    pan=e.button===2||e.button===1||e.shiftKey
    moved=pointers.size>1
    canvas.classList.add('dragging')
  })
  canvas.addEventListener('pointermove',e=>{
    const last=pointers.get(e.pointerId)
    if(!last){if(e.pointerType==='mouse')hover(e.clientX,e.clientY);return}
    if(!origin)return
    const p=read(e)
    if(!moved && gap(p,origin)<4)return
    if(!moved || pointers.size>1)interact()
    moved=true
    const dx=p.x-last.x,dy=p.y-last.y
    if(pointers.size>=2) {
      const other=Array.from(pointers.entries()).find(([i])=>i!==e.pointerId)![1]
      const ratio=gap(last,other)/Math.max(3,gap(p,other))
      rig.zoom(clamp(ratio,.77,1.26),(p.x+other.x)/2,(p.y+other.y)/2)
      if(rig.frame!=='follow') rig.pan(dx*.5,dy*.5)
    } else if (pan) rig.pan(dx,dy)
    else rig.orbit(dx*4.45/Math.max(500,canvas.clientWidth),dy*2.25/Math.max(440,canvas.clientHeight))
    pointers.set(e.pointerId,p)
  })
  const release=(e:PointerEvent)=>{
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId)
    if(pointers.size===0) {
      canvas.classList.remove('dragging')
      if (!moved && !pan && e.type==='pointerup') {
        const now=performance.now()
        if(now-lastTap<300){interact(); rig.zoom(.5,e.clientX,e.clientY);lastTap=0}
        else {lastTap=now; click(e.clientX,e.clientY)}
      }
      origin=null
    }
  }
  canvas.addEventListener('pointerup',release)
  canvas.addEventListener('pointercancel',release)
  canvas.addEventListener('lostpointercapture',release)
  canvas.addEventListener('pointerleave',()=>hover(-100,-100))
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    interact()
    const impulse=e.deltaY*(e.deltaMode===1?.032:e.ctrlKey?.012:.00162)
    rig.zoom(Math.exp(clamp(impulse,-.63,.63)),e.clientX,e.clientY)
  },{passive:false})
}
