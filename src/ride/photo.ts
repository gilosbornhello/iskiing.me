import { clamp, ease } from '../scene/field'
import type { Powder } from './powder'
import type { RideLens } from './lens'
import type { Session } from './session'
import { techniques } from './technique'

const names=['still','carve','brake','tuck','spin','grab','flip','demo','wall']

/** Reproducible still frames for the resort gallery. Keep all poses, contact,
 * flight and powder on the same simulation as a live run. A still is never
 * started as a Session, so a picture alone cannot complete a passport entry. */
export function takePhoto(q:URLSearchParams,s:Session,lens:RideLens,wake:Powder,night:number) {
  const pose=q.get('photo')
  if (s.mode!=='play' || !pose || !names.includes(pose)) return false
  const read=(k:string,f:number,min:number,max:number)=>{
    const raw=q.get(k), n=Number(raw)
    return !raw || !Number.isFinite(n)?f:clamp(n,min,max)
  }
  const h=read('center',.52,.16,.84), x=read('left',.5,.15,.85)
  lens.compose(read('zoom',1,.47,3.75),read('azimuth',0,-360,360),read('rise',0,-6,24),x,h)
  const skier=s.skier
  if (!skier || pose==='still') return true
  const skill=s.options.skill
  const demo=skill && pose==='demo'?techniques[skill]:undefined
  skier.startGliding(read('velocity',demo?.pace??18,3.2,26))
  const u=read('frame',demo?.25:.5,0,1)
  if (skier.pipe && pose==='wall') {
    skier.pipe.side=q.get('wall')==='right'?-1:1
    wake.update(skier.rider,0,night)
    for (let i=0;i<630 && !skier.done;i++) {
      skier.step(1/90,skier.cruise())
      if (i%3===2) wake.update(skier.rider,1/30,night)
      if (skier.pipe.air>0 && skier.pipe.rotation>=ease(Math.min(.99,u))) break
    }
    s.guide.position=skier.fraction
    return true
  }
  if (demo) {
    const target=u*demo.period
    wake.update(skier.rider,0,night)
    for (let i=0;i<1080 && skier.s<target && !skier.done;i++) {
      skier.step(1/90,skier.cruise(skill))
      if (i%3===2) wake.update(skier.rider,1/30,night,skier.form.brake)
    }
    s.guide.position=skier.fraction
    return true
  }
  const input={
    turn:read('turn',pose==='carve'?.76:pose==='brake'?.53:0,-1,1),
    push:pose==='tuck'?1:0,
    brake:pose==='brake'?1:0,
  }
  const air=pose==='flip' || pose==='spin' || pose==='grab'
  if (air) skier.jump(pose,input)
  const duration=u*(air?skier.airLength:.86)
  const n=Math.max(1,Math.ceil(duration*90)), dt=duration/n
  wake.update(skier.rider,0,night)
  for (let i=0;i<n && !skier.done;i++) {
    skier.step(dt,input)
    wake.update(skier.rider,dt,night,skier.form.brake)
  }
  s.guide.position=skier.fraction
  return true
}
