/** Reconstruct the foreground subject at each audio control time. This shares
 * the travelled-distance clock, airborne intervals and tower positions with
 * the live player. No audio files or outside services are involved. */
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
import {atlas,skiers} from '../atelier/site.mjs'
import {Way} from '../src/scene/field.ts'
import {Carrier} from '../src/scene/motion.ts'
import {ContactSound} from '../src/scene/sound.ts'
import {resort} from '../src/data/resorts.ts'

const hz=120
const credit='© OpenStreetMap contributors, https://www.openstreetmap.org/copyright. Elevation produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.'

export async function run(command,args){
  const job=spawn(command,args,{stdio:'inherit'})
  const [code]=await once(job,'exit')
  assert.equal(code,0,command+' failed')
}

function sample(key,at,skip,duration,native){
  if(!key||key==='Yunding')return null
  let guest
  if(key[0]==='L'){
    const line=atlas.lifts.find(l=>l.id===key.slice(1))
    guest=new Carrier(line,new Way(line.loop,true),native?10:0)
    if(!native)guest.progress=at*line.upEnd
  }else{
    const route=atlas.routes.find(r=>r.id===key)
    const choices=skiers(route)
    if(native)guest=choices[key==='1A'?1:0]
    else{
      const candidates=choices.filter(r=>!r.cross||r.line<=-1)
      guest=candidates.sort((a,b)=>Math.abs(a.progress-at)-Math.abs(b.progress-at))[0]
      guest.progress=at
      guest.pose()
    }
  }
  guest.advance(skip)
  const contact=new ContactSound(),trace=[]
  let impacts=0,rollers=0
  for(let n=0;n<=Math.ceil(duration*hz);n++){
    const prev=contact.landing,rack=contact.pulley
    if(n)guest.advance(1/hz)
    contact.sample(guest,1/hz)
    if(contact.landing>prev+.15)impacts++
    if(contact.pulley>=.5&&rack<.5)rollers++
    const {edge,landing,pan,speed,drive,pulley}=contact
    const row=[edge,landing,pan,speed,drive,pulley]
    assert(row.every(Number.isFinite))
    trace.push(row.map(x=>+x.toFixed(5)))
  }
  console.log(key,skip.toFixed(3)+'s / '+duration.toFixed(3)+'s',impacts+' landings,',rollers+' rollers')
  return trace
}

function stamp(t){
  const ms=Math.round(t*1000)
  return '00:'+String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
    +','+String(ms%1000).padStart(3,'0')
}

export async function sounds(base,native){
  const fps=native?24:30
  let clips=[]
  if(native){
    const cuts=JSON.parse(await readFile('atelier/data/yunding/reel.json','utf8'))
    clips=cuts.map(([first,path,title],i)=>{
      const start=first-1,end=i+1<cuts.length?cuts[i+1][0]-1:1440
      return {start,end,title,path,begin:start,skip:start/fps,duration:(end-start)/fps}
    })
  }else{
    const edit=JSON.parse(await readFile(join(base,'edit.json'),'utf8'))
    assert.equal(edit.fps,fps)
    assert.equal(edit.scenes.length,resort.show.length)
    let position=0
    clips=edit.scenes.map(([n,trim],i)=>{
      const {title,path,at,eye}=resort.show[i]
      const start=i===0?0:position+edit.fade/2
      const end=position+n-(i===edit.scenes.length-1?0:edit.fade/2)
      const row={start,end,title,path,begin:position,skip:(trim+1)/fps,at,eye,duration:n/fps}
      position+=n-edit.fade
      return row
    })
  }
  assert.equal(clips[0].start,0)
  assert.equal(clips.at(-1).end,60*fps)
  const name=native?'Blender 原生展播':'网页微缩雪场'
  const meta=[';FFMETADATA1','title=爱滑雪么 · iskiing.me · 崇礼云顶 · '+name,'artist=iskiing.me',
    'comment=Rendered from the iskiing.me interactive model. '+credit.replaceAll(';','\\;')]
  const subs=[]
  const cues=[]
  for(const [i,row] of clips.entries()){
    assert(row.end>row.start&&(!i||row.start===clips[i-1].end))
    const {start,end,title,path,begin,skip,at,eye,duration}=row
    meta.push('[CHAPTER]','TIMEBASE=1/'+fps,'START='+start,'END='+end,'title='+title)
    const label=path&&path!=='Yunding'?path+'　'+title:'崇礼云顶　·　'+(i===0?'1∶1000':title)
    subs.push((i+1)+'\n'+stamp(start/fps)+' --> '+stamp(end/fps-.012)+'\n'+label+'\n')
    const trace=sample(path,at,skip,duration,native)
    if(trace)cues.push({path,time:begin/fps,duration,eye:!!eye,trace})
  }
  await writeFile(join(base,'chapters.txt'),meta.join('\n')+'\n')
  await writeFile(join(base,'chapters.srt'),subs.join('\n')+'\n')
  await writeFile(join(base,'sound.json'),JSON.stringify({hz,cues,native}))
  await run(process.env.PYTHON||'.venv/bin/python',['qa/film_sound.py',base])
}

if(import.meta.main)await sounds(process.argv[2],process.argv[3]==='native')
