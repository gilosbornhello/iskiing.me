import type { RunResult } from './ride/types'

export type Favorite={resort:string,name:string,route?:string,routeName?:string}
export type { RunResult }
const volatile=new Map<string,string>()
export function readLocal(key:string) {
  try { return volatile.get(key)??localStorage.getItem('iskiing.'+key) }
  catch { return volatile.get(key)??null }
}
export function writeLocal(key:string,value:string) {
  try { localStorage.setItem('iskiing.'+key,value); volatile.delete(key); return true }
  catch { volatile.set(key,value); return false }
}
function parse(key:string) {
  try { return JSON.parse(readLocal(key)??'null') }
  catch { return null }
}
const str=(s:unknown):s is string=>typeof s==='string'&&s.length<=300
export function favorites():Favorite[] {
  const list:unknown=parse('favorites')
  return Array.isArray(list)?list.filter(v=>v&&str(v.resort)&&str(v.name)&&
    (v.route===undefined||str(v.route))&&(v.routeName===undefined||str(v.routeName))):[]
}
export function isFavorite(resort:string,route?:string){
  return favorites().some(f=>f.resort===resort&&f.route===route)
}
export function toggleFavorite(item:Favorite) {
  const list=favorites()
  const found=list.findIndex(f=>f.resort===item.resort&&f.route===item.route)
  if(found>=0)list.splice(found,1)
  else list.unshift(item)
  writeLocal('favorites',JSON.stringify(list))
  return found<0
}

const metrics=['distance','drop','duration','maxSpeed','gates','combo','score','tricks','falls','lifts'] as const
function valid(v:RunResult){
  return v&&str(v.id)&&str(v.at)&&str(v.resort)&&str(v.route)&&(v.routeName===undefined||str(v.routeName))&&
    ['gold','silver','bronze','none'].includes(v.medal)&&Number.isFinite(Date.parse(v.at))&&
    (v.gear==='skis'||v.gear==='board')&&(v.mode==='play'||v.mode==='race')&&typeof v.complete==='boolean'&&
    metrics.every(k=>Number.isFinite(v[k])&&v[k]>=0)
}
export function history():RunResult[]{
  const list:unknown=parse('history')
  return Array.isArray(list)?list.filter(valid):[]
}
export function completed(r:RunResult){return r.complete&&r.lifts===0&&r.distance>0}
export const stamps=(runs=history())=>new Set(runs.filter(completed).map(r=>r.resort))
export function installLog(){
  window.addEventListener('iskiing:run',e=>{
    const result=(e as CustomEvent<RunResult>).detail
    if(!valid(result))return
    const list=history()
    if(list.some(v=>v.id===result.id))return
    writeLocal('history',JSON.stringify([result,...list].slice(0,3000)))
  })
}

// Quiet, original pentatonic arpeggio. The position freezes in the background.
let audio:AudioContext|undefined, loop:number|undefined, beat=0
let mutedForVideo=false
export const getMusic=()=>readLocal('music')==='on'
function stop(){
  window.clearInterval(loop)
  loop=undefined
  audio?.suspend().catch(()=>{})
}
function start(){
  if(document.hidden||mutedForVideo||!getMusic()||typeof AudioContext==='undefined')return
  let ctx:AudioContext
  try{
    ctx=audio??=new AudioContext()
    if(ctx.state!=='running')ctx.resume().catch(()=>{})
  }catch{return}
  if(loop!==undefined)return
  const sequence=[0,7,14,16,19,14,9,7,-3,4,9,12,16,19,14,7,-5,2,7,14,16,9,7,2,-8,-1,7,9,14,12,7,4]
  function play(){
    const note=sequence[beat++%sequence.length]
    const t=ctx.currentTime
    const tone=ctx.createOscillator(),gain=ctx.createGain()
    tone.frequency.value=220*Math.pow(2,note/12)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(.034,t+.075)
    gain.gain.exponentialRampToValueAtTime(.00001,t+3.3)
    tone.connect(gain).connect(ctx.destination)
    tone.start(t);tone.stop(t+3.4)
    tone.onended=()=>{tone.disconnect();gain.disconnect()}
  }
  play()
  loop=window.setInterval(play,775)
}
export function cinemaSound(on:boolean){
  mutedForVideo=on
  if(on)stop()
  else if(audio)start()
}
export function toggleMusic(){
  writeLocal('music',getMusic()?'off':'on')
  if(getMusic())start()
  else stop()
  return getMusic()
}
export function enableMusic(){
  if(typeof window==='undefined')return
  window.addEventListener('pointerdown',start,{passive:true})
  window.addEventListener('keydown',start)
  document.addEventListener('visibilitychange',()=>document.hidden?stop():audio&&start())
  window.addEventListener('pagehide',stop)
  window.addEventListener('pageshow',()=>audio&&start())
}
