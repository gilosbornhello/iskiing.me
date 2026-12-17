import { isLift, type Item } from '../data/resorts'
import type { Exit, Leg, Network } from '../lodge/network'

export type Departure = {finish:true} | {next:Exit}

/** One directed junction at a time, with navigation and steering kept
 * separate. A planned leg may end halfway down an otherwise longer route. */
export class Guide {
  readonly net:Network
  private legs:Leg[]
  index=0
  key=''
  start=0
  position=0
  selected?:Exit
  stay=false
  private held=0
  private sign=0
  private stayUntil=-1

  constructor(net:Network,plan:Leg[]=[]) {
    this.net=net
    this.legs=plan
  }

  get current():Item { return this.net.items.get(this.key)! }
  get length() { return this.net.length(this.key) }
  get count() { return this.legs.length }
  get leg():Leg|undefined { return this.legs[this.index] }
  get end() { return this.leg?.end??1 }
  get plan() { return this.legs.map(x=>({...x})) }
  get nextLeg():Exit|undefined {
    const next=this.legs[this.index+1]
    if (next) return this.net.exits(this.key).find(e=>
      e.to===next.key && Math.abs(e.at-this.end)<.00001 && Math.abs(e.enter-next.start)<.00001)
  }
  get pending() {
    if (this.selected) return this.selected
    if (!this.stay) return this.nextLeg
  }
  get remaining() { return Math.max(0,(this.end-this.position)*this.length) }
  get nearby() {
    const pending=this.pending
    const all=this.available()
    const first=all[0]
    if (!first || this.distance(first)>138) return []
    const group=all.filter(e=>(e.at-first.at)*this.length<20)
    if (pending && !group.includes(pending) && this.distance(pending)<145) group.unshift(pending)
    return group
  }
  get suggestion() {
    return this.pending ?? (this.stay||this.leg?undefined:this.net.next(this.key))
  }
  distance(exit:Exit) { return (exit.at-this.position)*this.length }
  available() {
    return this.net.exits(this.key)
      .filter(e=>e.at>=this.position-.00001)
      .sort((a,b)=>a.at-b.at || a.turn-b.turn)
  }
  /** Two pistes may connect more than once. Retain short route IDs on
   * simple junctions, but give repeated connections a stable identity. */
  value(exit:Exit) {
    const all=this.net.exits(this.key)
    if (all.find(e=>e.to===exit.to)===exit) return exit.to
    return exit.to+'~'+all.indexOf(exit)
  }
  resolve(value:string) {
    return this.net.exits(this.key).find(e=>this.value(e)===value)
  }

  open(key:string,at:number) {
    this.key=key
    this.position=this.start=at
    this.held=this.sign=0
    this.selected=undefined
    this.stay=false
    this.stayUntil=-1
  }

  choose(exit?:Exit) {
    if (exit && (this.distance(exit)<-.1 || exit.from!==this.key)) return
    if (!exit || exit!==this.nextLeg) {
      this.legs=[]
      this.index=0
    }
    this.selected=exit
    this.stay=!exit
    this.held=0
    // 'Straight on' inhibits steering only through this junction. Leave
    // its options visible so the user can change their mind before it.
    this.stayUntil=-1
    if (exit) return
    const options=this.available()
    const group=options.filter(e=>(e.at-options[0].at)*this.length<20)
    const last=group.at(-1), next=this.net.next(this.key)
    this.stayUntil=!last || next && group.includes(next) ? 1 : last.at+.000001
  }

  side(sign:number,near=false) {
    const options=near?this.nearby:this.available()
    if (!options.length) return
    const at=options[0].at
    const group=options.filter(e=>Math.abs(e.at-at)*this.length<24)
    const matches=group.filter(e=>e.turn*sign>0)
    const exit=matches.sort((a,b)=>sign*(b.turn-a.turn))[0]
    if (exit) this.choose(exit)
    else this.choose()
    return exit
  }

  /** Deliberate sustained steering in the final approach can choose a fork.
   * A button selection always wins over an accidental last-frame deflection. */
  steer(dt:number,turn:number) {
    if (this.stay || this.pending || this.leg || Math.abs(turn)<.68 || isLift(this.current)) {
      this.held=0
      return
    }
    const sign=Math.sign(turn)
    if (this.sign!==sign) this.held=0
    this.sign=sign
    this.held+=dt
    if (this.held<.37) return
    const group=this.nearby
    if (group[0] && this.distance(group[0])<28 && group.some(e=>e.turn*sign>.09)) {
      return this.side(sign,true)
    }
  }

  advance(t:number,automatic:boolean):Departure|undefined {
    this.position=t
    if (this.pending && t+.000001>=this.pending.at) return {next:this.pending}
    if (this.stay && t>this.stayUntil) this.stay=false
    if (t+.000001<this.end) return
    if (!this.leg && !this.stay) {
      const next=this.net.next(this.key)
      if (next && (automatic || !isLift(this.net.items.get(next.to)!))) return {next}
    }
    return {finish:true}
  }

  depart(e:Exit) {
    if (this.leg && e===this.nextLeg) this.index++
    else { this.legs=[]; this.index=0 }
    this.open(e.to,e.enter)
  }
}
