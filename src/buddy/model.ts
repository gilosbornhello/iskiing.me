import { newTrip, shortlist, type Channel, type Trip, type Suggestion } from './trip'
import type { Language } from '../i18n/core'

type Exchange={status:'off'|'refused'|'withdrawn'} | {status:'waiting'|'open',channel:Channel}
interface Pair {
  suggestion:Suggestion
  mutual:boolean
  profile:'locked'|'available'|'withdrawn'
  exchange:Exchange
}
export const reasons=['spam','harassment','underage','other'] as const
export type Reason=typeof reasons[number]

/** A single fictional trip, held only in memory. The agent projection has
 * no access to private profiles and cannot perform actions on a match. */
export class BuddyDemo {
  trip:Trip
  mode:'manual'|'consent'|'agent'='manual'
  pair?:Pair
  private skips=new Set<string>()
  private hidden=new Set<string>()
  reports=new Map<string,Reason>()

  constructor(language:Language){this.trip=newTrip(language)}
  get suggestions(){
    if(this.pair||this.mode==='consent')return []
    const list=shortlist(this.trip,new Set([...this.hidden,...this.skips]))
    return this.mode==='agent'?list.slice(0,3):list
  }
  get canRestore(){return this.skips.size>0}

  edit(trip:Trip){
    if(this.pair||!trip.interests.length||trip.interests.length>3)return
    this.trip={...trip,interests:[...trip.interests]}
    this.mode='manual'
    this.skips.clear()
  }
  delegate(){if(!this.pair&&this.mode==='manual')this.mode='consent'}
  authorize(){if(!this.pair&&this.mode==='consent')this.mode='agent'}
  revoke(){this.mode='manual'}

  skip(id:string){
    if(this.suggestions.some(row=>row.person.id===id))this.skips.add(id)
  }
  restore(){this.skips.clear()}

  // Both the manually selected plan and an agent draft require the person
  // to inspect the invitation and explicitly confirm it on the next screen.
  confirmInvite(id:string,confirmed:boolean){
    const row=this.suggestions.find(row=>row.person.id===id)
    if(!confirmed||!row)return
    this.revoke()
    this.pair={suggestion:row,mutual:false,profile:'locked',exchange:{status:'off'}}
  }
  end(){
    if(!this.pair)return
    this.hidden.add(this.pair.suggestion.person.id)
    this.pair=undefined
  }
  block(id:string,reason?:Reason){
    if(this.pair?.suggestion.person.id!==id&&!this.suggestions.some(row=>row.person.id===id))return
    this.hidden.add(id)
    if(reason)this.reports.set(id,reason)
    if(this.pair)this.end()
    this.revoke()
  }
  respond(accept:boolean){
    if(!this.pair||this.pair.mutual)return
    if(accept)this.pair.mutual=true
    else this.end()
  }

  unlock(){
    const p=this.pair
    if(p?.mutual&&p.suggestion.person.details&&p.profile==='locked')p.profile='available'
  }
  withdrawProfile(){
    if(this.pair?.profile==='available')this.pair.profile='withdrawn'
  }
  propose(channel:Channel,confirmed:boolean){
    const p=this.pair
    if(p?.mutual&&confirmed&&p.exchange.status==='off'&&p.suggestion.person.channels.includes(channel)){
      p.exchange={status:'waiting',channel}
    }
  }
  answer(accept:boolean){
    const p=this.pair
    if(p?.mutual&&p.exchange.status==='waiting'){
      p.exchange=accept?{status:'open',channel:p.exchange.channel}:{status:'refused'}
    }
  }
  withdraw(){
    const p=this.pair
    if(p?.exchange.status==='open')p.exchange={status:'withdrawn'}
    else if(p?.exchange.status==='waiting')p.exchange={status:'off'}
  }
}
