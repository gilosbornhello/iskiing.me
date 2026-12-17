import { MeshPhongMaterial } from 'three'
import { Rider } from '../scene/motion'
import { clamp, ease, mix } from '../scene/field'
import type { Mountain } from '../scene/world'
import type { Form, Skater } from './dynamics'
import { Athlete } from './kit'
import { poseSuit } from './rig'
import { save, saved, type RunResult } from './types'

interface Best { time:number; gates:number; score:number; frames:number[][] }
const key='ghost.v1.'

function read(id:string):Best|undefined {
  try {
    const b=JSON.parse(saved(key+id)??'null') as Best|null
    if (!b || !Number.isFinite(b.time) || !Number.isFinite(b.score) || !Number.isFinite(b.gates) ||
      !Array.isArray(b.frames) || b.frames.length<2 || b.frames.length>1024 ||
      b.frames.some((f,i)=>!Array.isArray(f) || (f.length!==8 && f.length!==16) ||
        f.length!==b.frames[0].length || !f.every(Number.isFinite) ||
        i>0 && (f[0]<b.frames[i-1][0] || f[1]<b.frames[i-1][1]))) return
    return b
  } catch { return }
}

/** Keep compact metre-keyed records only on this device. Faster runs can
 * pass the translucent skier. Close overlaps fade to protect readability. */
export class Echo {
  private readonly world:Mountain
  private readonly material=new MeshPhongMaterial({color:0x0786b7,emissive:0x054267,
    specular:0xb5fbff,shininess:32,transparent:true,depthWrite:false})
  private readonly form:Form={tuck:0,brake:0,grab:0,crash:0,catch:0}
  private figure?:Athlete
  private readonly frames:number[][]=[]
  private skier?:Skater
  private echo?:Rider
  private id=''
  best?:Best
  beaten=false
  enabled=saved('showGhost')!=='0'
  delta=0
  constructor(world:Mountain) {
    this.world=world
  }

  hide() { if (this.figure) this.figure.mesh.visible=false }
  reset(skier:Skater|undefined,resort:string) {
    this.hide()
    this.frames.length=0
    this.skier=skier
    this.echo=this.best=undefined
    this.beaten=false
    this.delta=0
    if (!skier?.race) return
    const r=skier.rider
    this.id=[resort,r.name,Math.round(skier.start*10),Math.round(skier.trail.length)].join('/')
    this.best=read(this.id)
    if (this.best) {
      this.echo=new Rider(r.run,r.path,0,1,r.height,this.world.atlas)
      if (!this.figure) {
        this.figure=new Athlete(this.material,this.best.frames[0][7]>50)
        this.figure.mesh.name='Personal best'
        this.figure.mesh.visible=false
        this.world.scene.add(this.figure.mesh)
      }
    }
    this.add()
  }
  add() {
    const s=this.skier
    if (!s?.race || this.frames.length>=1024) return
    const last=this.frames.at(-1)
    if (last && last[0]===Math.round(s.clock*100)) return
    if (!s.done && last && s.s-last[1]/100<.72) {
      if (s.speed>.1 || s.clock-last[0]/100<.18) return
      // Preserve the duration of a held stop with just two keyed poses.
      if (this.frames.at(-2)?.[1]===last[1]) this.frames.pop()
    }
    const r=s.rider
    const f=s.form
    this.frames.push([s.clock,s.s,s.x,r.air,r.roll,r.spin,r.flip,Number(r.board),
      Math.atan2(r.direction.x,r.direction.z),r.direction.y,r.phase,
      f.tuck,f.brake,f.grab,f.crash,f.catch].map(x=>Math.round(x*100)))
  }

  result(r:RunResult) {
    if (!this.skier?.race || !r.complete) return
    this.add()
    const b=this.best
    if (b && (r.gates<b.gates || r.gates===b.gates &&
      (r.score<b.score || r.score===b.score && r.duration>=b.time))) return
    this.beaten=save(key+this.id,JSON.stringify({time:r.duration,gates:r.gates,score:r.score,frames:this.frames}))
    if (!this.beaten) return
    try {
      const recent=JSON.parse(saved('recentGhosts')??'[]')
      const keys=[this.id,...(Array.isArray(recent)?recent.filter(k=>typeof k==='string' && k!==this.id):[])]
      for (const id of keys.slice(12)) localStorage.removeItem('iskiing.'+key+id)
      save('recentGhosts',JSON.stringify(keys.slice(0,12)))
    } catch { /* An unavailable store must never interrupt a finish. */ }
  }

  draw() {
    this.hide()
    const s=this.skier, r=this.echo, figure=this.figure
    if (!this.enabled || !this.best || !s || !r || !figure) return
    const frames=this.best.frames
    const between=(column:number,at:number)=>{
      let a=0,b=frames.length-1
      while (b-a>1) {
        const m=(a+b)>>1
        if (frames[m][column]<at*100) a=m
        else b=m
      }
      const f=frames[a],g=frames[b]
      const k=clamp((at*100-f[column])/Math.max(1,g[column]-f[column]))
      return (i:number)=>{
        if (i===5 || i===6 || i===8) {
          const delta=(g[i]-f[i])/100
          return f[i]/100+Math.atan2(Math.sin(delta),Math.cos(delta))*k
        }
        return mix(f[i],g[i],k)/100
      }
    }
    this.delta=s.clock-between(1,s.s)(0)
    if (s.clock>=this.best.time) return
    const sample=between(0,s.clock)
    const trail=s.trail
    const d=(s.start+sample(1))%trail.length, x=sample(2)
    r.progress=d/trail.length
    r.air=sample(3)
    trail.sample(d,x,r.pos)
    r.pos.y+=r.air+.072
    const gap=r.pos.distanceTo(s.rider.pos)
    if (gap<.93 || gap>130) return
    this.material.opacity=.34*clamp((gap-.93)/2.5)*clamp((130-gap)/25)
    const field=trail.ground,p=r.pos,h=p.y-r.air-.072,k=1-ease(r.air/.8)
    const dx=field.at(p.x-.56,p.z,h)-field.at(p.x+.56,p.z,h)
    const dz=field.at(p.x,p.z-.56,h)-field.at(p.x,p.z+.56,h)
    r.normal.set(dx*k,1.12,dz*k).normalize()
    trail.heading(d,r.forward)
    r.forward.y=-trail.grade(d)
    r.forward.normalize()
    const f=this.form
    if (frames[0].length===16) {
      const angle=sample(8), vertical=clamp(sample(9),-.95,.95)
      const plane=Math.sqrt(1-vertical*vertical)
      r.direction.set(plane*Math.sin(angle),vertical,plane*Math.cos(angle))
      r.phase=sample(10)
      f.tuck=sample(11)
      f.brake=sample(12)
      f.grab=sample(13)
      f.crash=sample(14)
      f.catch=sample(15)
    } else {
      r.direction.copy(r.forward)
      r.phase=s.clock*2.3
      f.tuck=f.grab=f.brake=f.crash=f.catch=0
    }
    r.roll=sample(4)
    r.spin=sample(5)
    r.flip=sample(6)
    r.equip(sample(7)>.5?'board':'skis')
    figure.equip(r.board)
    poseSuit(figure.pose,r,f,false)
    figure.mesh.visible=true
  }
}
