/** First-visit directory. Only a handful of starting points travel with the
 * welcome screen. Read the complete compressed catalogue on demand. */
import {readFile, writeFile} from 'node:fs/promises'
const {date,countries,runs,lifts,featured,areas}=JSON.parse(await readFile('public/global/catalog.json','utf8'))
const picks=[featured,...areas.filter(a=>/^[a-z-]+$/.test(a.id))]
const curated={chongli:'8C',hemu:'W6',beidahu:'R01',niseko:'R02',zermatt:'69','trois-vallees':'R03',dolomiti:'01',are:'49',whistler:'R03',vail:'R01','valle-nevado':'R01',cardrona:'R03',perisher:'R01',afriski:'R01'}
const {gunzipSync}=await import('node:zlib')
const stops=[]
for(const [id,code] of Object.entries(curated)){
  const site=JSON.parse(gunzipSync(await readFile('public/global/sites/'+id+'.bin')))
  const run=site.r.find(r=>r[0]===code)
  if(!run||!picks.some(p=>p.id===id))throw Error('Missing journey leg '+id+'/'+code)
  const [route,name,level,length]=run
  stops.push({id,route,name,level,length})
}
const data={date,countries,runs,lifts,total:areas.length,picks,stops}
await writeFile('src/earth/destinations.json',JSON.stringify(data)+'\n')
console.log(picks.length,'presets,',data.total,'areas,',countries,'countries & territories')
