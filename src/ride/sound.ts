import { clamp } from '../scene/field'
import { ContactSound } from '../scene/sound'
import type { Guest } from '../scene/traffic'
import type { Cue, Form } from './dynamics'

/** Gesture-started WebAudio. Locally synthesised wind, edges, lift rollers,
 * soft impacts and pitched flag chimes share one context and master gain. */
export class RideSound {
  enabled=false
  private ctx?:AudioContext
  private master!:GainNode
  private chimes!:GainNode
  private wind!:GainNode
  private edge!:GainNode
  private impact!:GainNode
  private rollers!:GainNode
  private filter!:BiquadFilterNode
  private pan?:StereoPannerNode
  private readonly contact=new ContactSound()

  private create() {
    const c=this.ctx=new AudioContext()
    const data=c.createBuffer(1,c.sampleRate*4,c.sampleRate)
    const samples=data.getChannelData(0)
    for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1
    const source=c.createBufferSource()
    source.buffer=data
    source.loop=true
    this.master=c.createGain()
    this.master.gain.value=0
    this.master.connect(c.destination)
    this.chimes=c.createGain()
    this.chimes.gain.value=0
    this.chimes.connect(c.destination)
    const noise=(frequency:number,q:number)=>{
      const filter=c.createBiquadFilter()
      filter.type='bandpass'
      filter.frequency.value=frequency
      filter.Q.value=q
      const gain=c.createGain()
      gain.gain.value=0
      source.connect(filter).connect(gain)
      return {filter,gain}
    }
    const wind=noise(355,.65),edge=noise(1400,.72),thump=noise(185,1.1),rollers=noise(430,.7)
    this.wind=wind.gain
    this.filter=edge.filter
    this.edge=edge.gain
    this.impact=thump.gain
    this.rollers=rollers.gain
    for (const g of [this.wind,this.impact,this.rollers]) g.connect(this.master)
    if (c.createStereoPanner) {
      this.pan=c.createStereoPanner()
      this.edge.connect(this.pan).connect(this.master)
    } else this.edge.connect(this.master)
    source.start()
  }

  async toggle(active:boolean) {
    if (!this.ctx) this.create()
    if (!this.enabled) await this.ctx!.resume()
    this.enabled=!this.enabled
    this.setLevel(active)
  }
  setLevel(active:boolean,finish=false) {
    if (!this.ctx) return
    const now=this.ctx.currentTime
    this.master.gain.setTargetAtTime(active && this.enabled?.22:0,now,.048)
    const bell=this.chimes.gain
    bell.cancelScheduledValues(now)
    bell.setTargetAtTime((active||finish) && this.enabled?.22:0,now,.026)
    if (finish) bell.setTargetAtTime(0,now+.94,.05)
  }
  cue(type:Cue,combo=0) {
    const c=this.ctx
    if (!c || !this.enabled) return
    const note=(hz:number,delay:number,duration:number,volume:number)=>{
      const oscillator=c.createOscillator(),gain=c.createGain()
      const t=c.currentTime+delay
      oscillator.frequency.value=hz
      gain.gain.setValueAtTime(.0001,t)
      gain.gain.exponentialRampToValueAtTime(volume,t+.015)
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
      oscillator.connect(gain).connect(this.chimes)
      oscillator.start(t)
      oscillator.stop(t+duration+.02)
      oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()}
    }
    if (type==='centre'||type==='hit') {
      const n=493.88*2**(Math.min(8,combo)/12)
      note(n,0,.34,.32)
      if (type==='centre') note(n*1.5,.078,.32,.2)
    } else if (type==='miss'||type==='fall') note(type==='fall'?82.4:185,.01,.35,.32)
    else if (type==='finish') for (const [i,n] of [392,493.88,587.33,784].entries()) note(n,i*.115,.47,.29)
    else if (type==='fork'||type==='lift') note(523.25,0,.36,.2)
  }

  update(guest:Guest,dt:number,form:Form) {
    if (!this.ctx || !this.enabled || dt<=0) return
    const now=this.ctx.currentTime
    const c=this.contact
    c.sample(guest,dt)
    this.wind.gain.setTargetAtTime(.18+.33*c.speed+.18*c.drive,now,.11)
    this.edge.gain.setTargetAtTime(.77*c.edge+.28*form.brake,now,.037)
    this.filter.frequency.setTargetAtTime(880+794*c.speed+630*c.edge,now,.065)
    this.impact.gain.setTargetAtTime(1.23*c.landing+.32*Math.abs(form.crash),now,.018)
    this.rollers.gain.setTargetAtTime(.64*c.pulley+.22*c.drive,now,.023)
    this.pan?.pan.setTargetAtTime(clamp(c.pan,-.6,.6),now,.058)
  }
}
