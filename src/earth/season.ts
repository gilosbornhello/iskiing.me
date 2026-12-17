import { completed, stamps, type RunResult } from '../account'
import { journeyStops, type Area } from './geo'

export function totals(runs:RunResult[],lookup:(id:string)=>Area|undefined){
  const visits=new Set<string>()
  const countries=new Set<string>()
  const races=new Map<string,RunResult>()
  let distance=0,drop=0,lifts=0,tricks=0,score=0,full=0,speed=0
  for(const run of runs){
    lifts+=run.lifts
    if(!run.distance)continue
    distance+=run.distance
    drop+=run.drop
    tricks+=run.tricks
    score+=run.score
    speed=Math.max(run.maxSpeed,speed)
    visits.add(run.resort)
    const code=lookup(run.resort)?.code
    if(code)countries.add(code)
    if(!completed(run))continue
    full++
    if(run.mode==='race'){
      const top=races.get(run.resort)
      if(!top||run.gates>top.gates||run.gates===top.gates&&run.score>top.score)races.set(run.resort,run)
    }
  }
  const earned=stamps(runs)
  return {distance,drop,lifts,tricks,score,full,speed,visits:visits.size,countries:countries.size,
    races,gold:[...races.values()].filter(r=>r.medal==='gold').length,earned,
    stopCount:journeyStops.filter(stop=>earned.has(stop.id)).length}
}
export type Totals=ReturnType<typeof totals>
