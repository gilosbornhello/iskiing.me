import { Vector3 } from 'three'
import { clamp } from '../scene/field'
import type { Session } from './session'

const p=new Vector3(), t=new Vector3(), user=new Vector3()
const GOLD='#ff8b43', ICE='#63eaff'

/** Course-up map. Coordinates come from the same route metre clock as the
 * camera. Race gates are drawn at their true cross-track positions. */
export class MiniMap {
  private readonly ctx:CanvasRenderingContext2D
  private last=0
  private key=''
  constructor(node:HTMLCanvasElement) {
    node.width=320
    node.height=200
    this.ctx=node.getContext('2d')!
    this.ctx.scale(2,2)
  }

  draw(session:Session,now:number) {
    const guide=session.guide, path=guide.net.paths.get(guide.key)!
    if (this.key===guide.key && now-this.last<86) return
    this.key=guide.key
    this.last=now
    const g=this.ctx
    const rider=session.guest, skier=session.skier
    user.copy(rider.pos)
    const pos=guide.position*path.length
    const range=Math.max(12,Math.min(path.length,session.lift?240:skier?.race?103:160))
    const zoom=74/range
    const f=rider.forward, length=Math.max(.0001,Math.hypot(f.x,f.z))
    const fx=f.x/length, fz=f.z/length
    const point=(s:number,x=0)=>{
      if (skier) skier.trail.sample(s,x,p)
      else path.get(s,p)
      const dx=p.x-user.x,dz=p.z-user.z
      return [80+(dz*fx-dx*fz)*zoom,74-(dx*fx+dz*fz)*zoom] as const
    }
    g.clearRect(0,0,160,100)
    g.lineJoin='round'
    g.lineCap='round'
    const line=(s0:number,s1:number,colour:string,weight:number)=>{
      g.beginPath()
      const count=Math.max(1,Math.ceil(Math.abs(s1-s0)/5))
      for (let i=0;i<=count;i++) {
        const xy=point(s0+(s1-s0)*i/count)
        if (i===0) g.moveTo(...xy)
        else g.lineTo(...xy)
      }
      g.strokeStyle=colour
      g.lineWidth=weight
      g.stroke()
    }
    const start=clamp(pos-range*.5,0,path.length)
    const end=clamp(pos+range*1.6,0,path.length)
    line(start,end,'#a8deff30',Math.max(9,2*(skier?.trail.width??1)*zoom))
    line(start,pos,'#79abc8',2)
    line(pos,end,'#f5fbff',2.8)
    if (skier?.race) {
      for (const gate of skier.race.gates) {
        if (gate.lap!==skier.lap || gate.d<start || gate.d>end) continue
        const [x,y]=point(gate.d,gate.x)
        g.fillStyle=gate.mark==='miss'?'#ff936a':gate.mark==='hit'?ICE:GOLD
        g.fillRect(x-4,y-2,8,4)
      }
    } else {
      for (const exit of guide.nearby) {
        const [x,y]=point(exit.at*path.length)
        const aimed=guide.pending===exit
        g.strokeStyle=aimed?ICE:'#90bdcf'
        g.lineWidth=aimed?3.5:2
        g.beginPath()
        g.moveTo(x,y)
        const next=guide.net.paths.get(exit.to)!
        const orig=next.get(exit.enter*next.length,p)
        for (let i=1;i<=18;i++) {
          next.get(exit.enter*next.length+range*i/20,t)
          const dx=t.x-orig.x,dz=t.z-orig.z
          g.lineTo(x+(dz*fx-dx*fz)*zoom,y-(dx*fx+dz*fz)*zoom)
        }
        g.stroke()
      }
    }
    g.beginPath()
    g.moveTo(80,63); g.lineTo(87,81); g.lineTo(80,78); g.lineTo(73,81); g.closePath()
    g.fillStyle=GOLD
    g.fill()
    g.lineWidth=1.7
    g.strokeStyle='#fff'
    g.stroke()
  }
}
