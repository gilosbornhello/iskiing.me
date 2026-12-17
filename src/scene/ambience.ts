import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, Points, PointsMaterial,
  type PerspectiveCamera, type Scene, Vector3, AdditiveBlending,
} from 'three'
import { type Atlas } from '../data/resorts'
import { clamp } from './field'
import { ContactSound } from './sound'
import type { Guest } from './traffic'

function glow(sharp:boolean) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')!
  const g=ctx.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#fff')
  g.addColorStop(sharp?.55:.13,sharp?'#ffffffec':'#ffffffc8')
  g.addColorStop(.57,sharp?'#ffffffbf':'#ffffff2f')
  g.addColorStop(1,'#ffffff00')
  ctx.fillStyle=g
  ctx.fillRect(0,0,64,64)
  return new CanvasTexture(canvas)
}

export class Ambience {
  snow=false
  private readonly snowfield:Points
  private readonly lamps:Points
  private readonly dust:Float32Array
  private readonly rates:Float32Array
  private readonly cameraFacing=new Vector3()

  constructor(scene:Scene,atlas:Atlas){
    const n=2100
    this.dust=new Float32Array(n*3)
    this.rates=new Float32Array(n)
    for(let i=0;i<n;i++){
      this.dust[i*3]=(Math.random()-.5)*2.35
      this.dust[i*3+1]=(Math.random()-.5)*1.60
      this.dust[i*3+2]=(Math.random()-.5)*1.8
      this.rates[i]=.66+Math.random()*.55
    }
    const snow=new BufferGeometry()
    snow.setAttribute('position',new BufferAttribute(this.dust,3))
    this.snowfield=new Points(snow,new PointsMaterial({
      map:glow(true),size:.0035,transparent:true,opacity:.77,depthWrite:false,sizeAttenuation:true,fog:false,
    }))
    this.snowfield.frustumCulled=false
    const lamps=new BufferGeometry()
    const pos=atlas.lamps.flat()
    lamps.setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
    this.lamps=new Points(lamps,new PointsMaterial({
      color:new Color('#ffca7d'),map:glow(false),size:10,sizeAttenuation:false,
      transparent:true,opacity:0,depthWrite:false,blending:AdditiveBlending,
    }))
    scene.add(this.snowfield,this.lamps)
  }

  update(dt:number,cam:PerspectiveCamera,radius:number,night:number) {
    const show=night>.095
    this.lamps.visible=show
    if(show){
      const m=this.lamps.material as PointsMaterial
      m.opacity=night*.93
      m.size=9+clamp((720-radius)/720)*19
    }
    this.snowfield.visible=this.snow
    if(!this.snow)return
    const cube=Math.min(radius,1050)
    this.snowfield.scale.setScalar(cube)
    this.snowfield.position.copy(cam.position).addScaledVector(cam.getWorldDirection(this.cameraFacing),cube*.82)
    ;(this.snowfield.material as PointsMaterial).size=.0038*cube
    const s=dt*(.045+clamp(20/cube)*.092)
    for(let i=0;i<this.rates.length;i++){
      const j=i*3
      this.dust[j]+=s*(.07+.29*this.rates[i])
      this.dust[j+1]-=s*this.rates[i]
      if (this.dust[j+1]<-.80)this.dust[j+1]+=1.6
      if (this.dust[j]>1.175)this.dust[j]-=2.35
    }
    this.snowfield.geometry.attributes.position.needsUpdate=true
  }
}

/** No microphone, network clips or autoplay. Wind and ski-on-snow noise start on explicit input. */
export class AlpineSound {
  enabled=false
  private context?:AudioContext
  private master?:GainNode
  private edge?:GainNode
  private cut?:BiquadFilterNode
  private impact?:GainNode
  private drive?:GainNode
  private sheave?:GainNode
  private pan?:StereoPannerNode
  private readonly contact=new ContactSound()
  private init(){
    const c=this.context=new AudioContext()
    const buf=c.createBuffer(2,c.sampleRate*8,c.sampleRate)
    for(let ch=0;ch<2;ch++){
      const arr=buf.getChannelData(ch)
      for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1
    }
    const source=c.createBufferSource()
    source.buffer=buf
    source.loop=true
    const master=this.master=c.createGain()
    master.gain.value=0
    master.connect(c.destination)
    const low=c.createBiquadFilter()
    low.type='lowpass'
    low.frequency.value=490
    low.Q.value=.37
    const high=c.createBiquadFilter()
    high.type='highpass'
    high.frequency.value=100
    source.connect(high).connect(low).connect(master)
    const cut=this.cut=c.createBiquadFilter()
    cut.type='bandpass'
    cut.frequency.value=2500
    cut.Q.value=.58
    const edge=this.edge=c.createGain()
    edge.gain.value=0
    const pan=this.pan=c.createStereoPanner()
    source.connect(cut).connect(edge).connect(pan).connect(master)

    const thump=c.createBiquadFilter()
    thump.type='bandpass'
    thump.frequency.value=243
    thump.Q.value=.81
    const impact=this.impact=c.createGain()
    impact.gain.value=0
    source.connect(thump).connect(impact).connect(master)

    const carriage=c.createOscillator()
    carriage.type='sine'
    carriage.frequency.value=88.45
    const drive=this.drive=c.createGain()
    drive.gain.value=0
    carriage.connect(drive).connect(master)
    carriage.start()
    const roller=c.createBiquadFilter()
    roller.type='bandpass'
    roller.frequency.value=395
    roller.Q.value=.75
    const sheave=this.sheave=c.createGain()
    sheave.gain.value=0
    source.connect(roller).connect(sheave).connect(master)
    const gust=c.createOscillator()
    const amount=c.createGain()
    gust.frequency.value=.116
    amount.gain.value=127
    gust.connect(amount).connect(low.frequency)
    source.start()
    gust.start()
  }
  async toggle(){
    if (!this.context)this.init()
    await this.context!.resume()
    this.enabled=!this.enabled
    this.setLevel(this.enabled)
  }
  setLevel(active:boolean) {
    if(this.context) this.master!.gain.setTargetAtTime(active&&this.enabled?.166:0,this.context.currentTime,.18)
  }
  follow(guest:Guest|null,dt:number) {
    if(!this.context||!this.enabled)return
    const t=this.context.currentTime
    const sound=this.contact
    sound.sample(guest,dt)
    this.edge!.gain.setTargetAtTime(.26*sound.edge,t,.038)
    this.pan!.pan.setTargetAtTime(sound.pan,t,.05)
    this.cut!.frequency.setTargetAtTime(890+520*sound.speed+510*sound.edge,t,.09)
    this.impact!.gain.setTargetAtTime(.53*sound.landing,t,.016)
    this.drive!.gain.setTargetAtTime(.035*sound.drive,t,.15)
    this.sheave!.gain.setTargetAtTime(.34*sound.pulley+.064*sound.drive,t,.014)
  }
}
