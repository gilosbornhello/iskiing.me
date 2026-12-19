import { localize, t } from '../i18n/core'
import { isLift, keyOf, type Atlas, type Item, type Lift } from '../data/resorts'
import type { Exit, Leg, Network } from '../lodge/network'
import { clamp, type HeightField } from '../scene/field'
import { Carrier } from '../scene/motion'
import type { Traffic } from '../scene/traffic'
import { Trail, raceRun } from './course'
import { Skater, type Notify } from './dynamics'
import { Guide } from './guide'
import { RideTraffic } from './fleet'
import { Overtake } from './overtake'
import { techniques, type TechniqueName } from './technique'
import { uniqueId, type Equipment, type Mode, type RunResult, type Steering } from './types'

// Keep the network's raw IDs and names intact. Only localize the name in the cue.
const announcedName=(item:Item)=>keyOf({...item,name:localize(item.name)})

export interface RouteOptions {
  resort:string
  route:string
  at:number
  mode:Mode
  gear:Equipment
  suit:string
  plan:Leg[]
  cruise:boolean
  chair:boolean
  skill?:TechniqueName
}
export interface WorldData { atlas:Atlas; field:HeightField }
export interface SessionListener {
  record:(result:RunResult)=>void
  open:(continuous:boolean)=>void
  cue:Notify
  finish:()=>void
}

export class Session {
  readonly options:RouteOptions
  readonly guide:Guide
  readonly traffic:Traffic
  private readonly world:WorldData
  private readonly events:SessionListener
  private readonly overtake:Overtake
  saved?:RunResult
  private obstacleFrame=0
  private liftedSeconds=0
  private started=false
  private ended=false
  private enteredHeight=0
  readonly history:RunResult[]=[]
  skier?:Skater
  lift?:Carrier
  liftRate=4

  constructor(world:WorldData,net:Network,traffic:Traffic,options:RouteOptions,events:SessionListener) {
    this.world=world
    this.events=events
    this.overtake=new Overtake(world.atlas)
    this.options={...options}
    this.traffic=traffic
    const route=net.items.has(options.route)?options.route:world.atlas.routes[0].id
    if (options.mode==='race') {
      const run=raceRun(world.atlas,net,route)
      if (run.id!==route) this.options.at=0
      this.options.route=run.id
      this.options.plan=[]
      this.options.cruise=false
      this.options.skill=undefined
    } else {
      const leg=options.plan[0]
      this.options.route=leg?.key??route
      if (leg) this.options.at=leg.start
    }
    this.guide=new Guide(net,this.options.plan)
    this.guide.open(this.options.route,clamp(this.options.at,0,.9999))
    this.open()
  }

  get mode() { return this.options.mode }
  get item():Item { return this.guide.current }
  get guest() { return this.lift ?? this.skier!.rider }
  get time() { return this.skier?.clock??this.liftedSeconds }
  get finished() { return this.ended }
  get progress() { return this.skier?.race?this.skier.s/this.skier.limit:this.guide.position }
  get height() { return this.guest.pos.y+this.world.atlas.datum }
  get distance() { return this.skier?.s??(this.guide.position-this.guide.start)*this.guide.length }
  get left() {
    return this.skier?.race?this.skier.limit-this.skier.s:this.guide.remaining
  }
  get speed() { return this.lift?.speed??this.skier?.speed??0 }

  /** A plan can deliberately end at a lookout halfway down a piste. Keep
   * that result, then let the same skier carry on from the exact endpoint. */
  get onward():Exit|undefined {
    const g=this.guide
    if (!this.ended || !this.skier || this.mode!=='play' || !g.leg || g.length*(1-g.position)<1) return
    return {from:g.key,to:g.key,at:g.position,enter:g.position,turn:0,gap:0,kind:'link'}
  }

  private open() {
    if (this.traffic instanceof RideTraffic) this.traffic.flush()
    this.skier=undefined
    this.lift=undefined
    this.liftedSeconds=this.obstacleFrame=0
    this.ended=false
    this.saved=undefined
    const item=this.guide.current
    this.traffic.exact=true
    if (isLift(item)) {
      this.lift=this.vehicle(item,this.guide.start,this.options.chair)
      this.enteredHeight=this.lift.pos.y
    } else {
      const trail=new Trail(item,this.guide.net.paths.get(item.id)!,this.world.field)
      this.skier=new Skater(trail,this.world.atlas,this.guide.start,this.options.gear,this.mode==='race',this.events.cue)
      this.traffic.hero=this.skier.rider
    }
    // An individual time trial uses a clear course. Carriers still run.
    if (this.traffic instanceof RideTraffic) this.traffic.focus(this.mode==='race')
    else if (this.mode==='race') this.traffic.guests.splice(0,this.traffic.guests.length,...this.traffic.carriers)
    else if (this.traffic.guests.length===this.traffic.carriers.length) {
      this.traffic.guests.unshift(...this.traffic.riders)
    }
  }

  start() {
    this.started=true
    this.skier?.startGliding()
  }

  private vehicle(line:Lift,at:number,chair:boolean) {
    const traffic=this.traffic
    const selected=traffic.follow(line,at,chair)
    if (selected instanceof Carrier) return selected
    // On a short mixed line, the only seat of the preferred type may
    // currently be travelling downhill. Rephase the whole loop in that case.
    const c=traffic.carriers.find(c=>c.lift===line && c.cabin!==chair)
      ?? traffic.carriers.find(c=>c.lift===line)
    if (!c) throw Error(t('无法搭乘这条上山线'))
    traffic.hero=c
    traffic.seek(at)
    if (line.type==='mixed') this.options.chair=!c.cabin
    return c
  }

  board(chair:boolean) {
    const lift=this.lift
    if (!lift || lift.lift.type!=='mixed') return
    this.options.chair=chair
    this.lift=this.vehicle(lift.lift,lift.fraction,chair)
  }

  equip(gear:Equipment) {
    if (this.options.skill && techniques[this.options.skill].gear!==gear) this.options.skill=undefined
    this.options.gear=gear
    this.skier?.equip(gear)
  }

  step(dt:number,input:Steering) {
    if (this.ended || !this.started) return
    if (this.lift) {
      this.liftedSeconds+=dt
      this.traffic.advance(dt*this.liftRate)
      this.advance(this.lift.fraction)
      return
    }
    const skier=this.skier!
    this.traffic.advance(dt)
    const nearby=this.traffic instanceof RideTraffic?this.traffic.nearby:this.traffic.riders
    const cruise=this.options.cruise
    skier.step(dt,cruise?this.overtake.steer(skier,skier.cruise(this.options.skill),nearby):input)
    if (this.mode==='race') {
      this.guide.position=skier.fraction
      if (skier.done) this.finish()
      return
    }
    if (++this.obstacleFrame%3===0) {
      skier.avoid(nearby,cruise)
    }
    if (!this.options.cruise) {
      const e=this.guide.steer(dt,input.turn)
      if (e) this.events.cue(t('即将转入 {route}',{route:announcedName(this.guide.net.items.get(e.to)!)}),'fork')
    }
    this.advance(skier.fraction)
  }

  private advance(t:number) {
    const action=this.guide.advance(t,this.options.cruise)
    if (!action) return
    if ('next' in action) this.transfer(action.next)
    else this.finish()
  }

  skipLift() {
    if (!this.lift || this.ended) return
    this.traffic.seek(.9999)
    this.advance(1)
  }

  transfer(e:Exit) {
    if (e.from!==this.guide.key) return
    this.record()
    const before=this.skier
    this.guide.depart(e)
    this.open()
    this.started=true
    const continuous=!!(before && this.skier && e.gap<5 && this.skier.connect(before))
    this.skier?.startGliding(continuous?before!.speed:5.6)
    this.events.open(continuous)
    const route=announcedName(this.item)
    this.events.cue(t(this.lift?'搭乘 {route}':'滑入 {route}',{route}),this.lift?'lift':'fork')
  }

  finish() {
    this.ended=true
    this.record()
    this.events.finish()
  }

  result():RunResult {
    const ski=this.skier, race=ski?.race
    const round=(n:number)=>Math.round(n*100)/100
    const complete=race?!!ski?.done:this.guide.start<.005 && this.guide.position>=.995
    return {
      id:uniqueId(), at:new Date().toISOString(), resort:this.options.resort,mode:this.mode,
      route:this.guide.key,routeName:this.item.name,gear:this.options.gear,suit:this.options.suit,
      distance:ski?round(ski.s):0, drop:round(ski?.drop??0),duration:round(this.time),
      maxSpeed:round((ski?.maxSpeed??0)*3.6),gates:race?.hits??0,combo:race?.bestCombo??0,
      score:ski?.score??0,medal:race && complete?race.medal:'none',tricks:ski?.tricks??0,
      falls:ski?.falls??0,lifts:this.lift && this.lift.pos.y>this.enteredHeight && this.guide.position>.995?1:0,complete,
    }
  }

  record() {
    if (this.saved || !this.started) return
    const result=this.result()
    if (this.lift?!result.lifts:result.distance<4 && !result.complete) return
    this.saved=result
    this.history.push(result)
    this.events.record(result)
  }
}
