import { clamp, ease, tau } from '../scene/field'
import type { Trail } from './course'
import type { Equipment, Steering } from './types'
import type { Skater } from './dynamics'

interface Technique {
  title:string
  gear:Equipment
  /** Turn period in route metres, lateral amplitude in metres, speed in m/s. */
  period:number
  span:number
  pace:number
  roll:number
  fold:number
}

export const techniques={
  carve:   {title:'单板刻滑',gear:'board',period:54,span:5.3,pace:15,roll:.65,fold:.24},
  short:   {title:'双板小回转',gear:'skis',period:19,span:1.75,pace:10.4,roll:.38,fold:.21},
  leaf:    {title:'单板落叶飘',gear:'board',period:32,span:5.17,pace:5.9,roll:.17,fold:.07},
  race:    {title:'双板竞技',gear:'skis',period:47,span:4.15,pace:23,roll:.72,fold:.91},
  extreme: {title:'单板极限刻滑',gear:'board',period:49,span:5.95,pace:13.4,roll:.97,fold:.37},
  parallel:{title:'双板平行',gear:'skis',period:59,span:3.64,pace:12.8,roll:.35,fold:.19},
} as const satisfies Record<string,Technique>

export type TechniqueName=keyof typeof techniques
export const technique=(key:string|null)=>key && Object.prototype.hasOwnProperty.call(techniques,key)?key as TechniqueName:undefined

export const lessons:Record<TechniqueName,string>={
  carve:'连续换刃，观察大弧线',
  short:'密集变向，保持节奏',
  leaf:'横板交替斜滑，缓慢控速',
  race:'压低姿态，快速切入弯道',
  extreme:'深度压刃，贴近雪面',
  parallel:'双板并行，平稳过弯',
}

function amplitude(spec:Technique,trail:Trail,d:number) {
  const w=Math.min(trail.room(d),trail.room(d+5),trail.room(d+12))
  return Math.min(spec.span,w*.62)
}

/** The demonstration and the practice line use one curve in route metres. */
export function practiceLine(skill:TechniqueName,trail:Trail,start:number,d:number) {
  const spec=techniques[skill]
  return Math.sin((d-start)*tau/spec.period)*amplitude(spec,trail,d)
}

/** Steer through a target curve with feed-forward for the approaching tangent.
 * The same gravity, steering lag, edge boundaries and landing checks apply as
 * for user input. Keep a shoulder clear on the narrowest upcoming passage. */
export function demonstrate(key:TechniqueName,s:Skater):Steering {
  const spec=techniques[key]
  const d=s.d
  const a=amplitude(spec,s.trail,d)
  const k=tau/spec.period
  const phase=s.s*k
  const lead=s.speed*(s.rider.board?.19:.145)
  const x=Math.sin(phase)*a
  const heading=Math.atan(a*k*Math.cos(phase+k*lead))
  const gain=s.rider.board?.765:.72
  const turn=clamp((heading+.12*(x-s.x))/gain,-.93,.93)
  const target=spec.pace*(key==='leaf'?1-.23*Math.sin(phase)**4:1)
  const push=clamp((target-s.speed)*.29)
  const brake=clamp((s.speed-target)*.165,0,.81)
  const weight=ease(s.speed/6)
  // A turn changes edges before the skis change heading. In the falling
  // leaf the deck stays across the slope while travel alternates sides.
  const load=Math.sin(phase+.14)
  const edge=key==='leaf'?.119+spec.roll*Math.cos(phase):spec.roll*load
  return {
    turn,push,brake,
    bank:edge*weight,
    slide:key==='leaf'?1.485+.115*Math.sin(phase):undefined,
    tuck:spec.fold*(.82+.18*Math.cos(phase*2)),
  }
}
