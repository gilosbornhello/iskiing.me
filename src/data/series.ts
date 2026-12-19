import { enrolled } from './world.generated'

/** Verified exhibits with an independent relief sheet, local shots and an area model.
 * Keep aliasing here so the skiing URLs continue to use the snapshot's stable IDs. */
export const originals=['genting','wanlong','xueruyi','thaiwoo','fulong','songhua','beidahu','changbaishan','hemu','koktokay','w1101207107','jiangjunshan','yabuli']
export const additions=['xiaohaituo','w1097096892','w1037156692','w1347997784','w1313911201','silk-road','w1033576624',
  'cuiyunshan','w1346380124','dolomiti-china','nanshan','w1355941502','w1333161786','w1358520412',
  'xiling','w1291650369','w1007213246','changchengling','r13797872','w1347762380','shixuechuan',
  'w756859588','w1355956620','w1524517512','w536749985','w1354183490','s13803','w1065847592',
  'w1312749200','w1291648706','w958363389','w1355944517','w549563446','w1125982668','w1355941468',
  'w998811773','s13824','w1312747745']

// Japan, Europe and North America use the snapshot's published line lengths.
// NZ lists 24 areas with ranked piste km, followed by six unranked flight zones.
export const collections:Record<string,string[]>={
  CN:[...originals,...additions],
  JP:['niseko','nozawa','zao','w1081650975','w773558920','w1087368359','hakuba','furano','w1081650641',
  'w479915906','w934055659','w913328023','w322310180','w997044732','w949500907','w679253285',
  'w1201572090','w773558921','w952129313','w937086872','w937384805','w677033105','w948328123',
  'w1567821254','w1189278314','w936983347','w464023310','w1257259815','w937101624','w682257433'],
  EU:['dolomiti','amade','trois-vallees','portes-du-soleil','paradiski','r17261841','w342018770','arlberg',
  'r4643831','zermatt'],
  NA:['whistler','park-city','big-sky','vail','deer-valley','w1124250244','s497','sun-peaks','w1144096092',
  'w531000583','w460246666','w530998526','w528965906','w476840539','s510','w531005986','w1228774360',
  'w1023308078','w476844342','w1388611703'],
  NZ:['cardrona','r11082908','coronet-peak','w627625381','r11082909','r6343180','remarkables','w409218690',
  'w1304015654','w506960983','r11082910','w991056806','w1020172394','w274760683','w274760686',
  'w850016471','w274760685','r11082907','w976135206','nz-hanmer','nz-tukino','w274760684','nz-awakino',
  'w339468206','nz-aoraki','nz-ben-ohau','nz-tasman','nz-harris','nz-richardson','nz-arrowsmith'],
}
export const modelIds=[...Object.values(collections).flat(),'chongli']
// The original five collections also contain simulated New Zealand scenes.
// The world tour visits one independent, surveyed area per country at a time.
export const byCountry=new Map(Object.entries(enrolled).map(([code,ids])=>[code,ids.split(' ')]))
const groups=Array.from(byCountry.values())
export const worldIds=Array.from({length:Math.max(...groups.map(g=>g.length))},(_,i)=>groups.flatMap(group=>group[i]?[group[i]]:[])).flat()
export const allModelIds=Array.from(new Set([...modelIds,...worldIds]))
const known=new Set(allModelIds)
export const regionOf=(id:string)=>Object.keys(collections).find(key=>collections[key].includes(id))??(known.has(id)&&id!=='chongli'?'world':'CN')
export function galleryLink(id:string){
  const zone=regionOf(id)
  return zone==='world'?'?view=world':zone==='CN'?'?view=china':'?view=featured&zone='+zone
}
export function relayStations(zone:string){
  if(zone==='world')return worldIds
  if(/^world-[A-Z]{2}$/.test(zone))return byCountry.get(zone.slice(6))
  if(Object.prototype.hasOwnProperty.call(collections,zone))return collections[zone]
}
export const modelId=(id:string|null)=>id==='langshan'?'w1101207107':id==='jikepulin'?'hemu':id??''
export const hasModel=(id:string|null)=>known.has(modelId(id))
// A stop can have named landmarks without enough geometry to draw houses.
// Do not fetch point-only data while watching the miniature or a relay.
export const mappedStops=[...collections.JP,...collections.EU,...collections.NA,...collections.NZ.slice(0,24)]
const pointsOnly=['w479915906','r6343180','w409218690','w1304015654','w1020172394','w976135206','nz-tukino','nz-awakino','w339468206']
export const villageIds=['chongli','genting','wanlong','thaiwoo','songhua','beidahu','changbaishan','jiangjunshan','yabuli','fulong',
  'cuiyunshan','dolomiti-china','nanshan','r13797872','s13803','shixuechuan','silk-road','w1033576624',
  'w1037156692','w1097096892','w1312749200','w1347762380','w1347997784','w1354183490','w1355941502',
  'w1524517512','w536749985','w549563446','w958363389','w998811773','xiaohaituo','xiling',
  ...mappedStops.filter(id=>!pointsOnly.includes(id))]
export function villageFile(id:string) {
  if(!villageIds.includes(id)&&!pointsOnly.includes(id))return
  return '/lodge/'+(id==='genting'||id==='wanlong'?'chongli':id)+'.json'
}
export const placeLink=(id:string)=>'?view=mountain&resort='+id+'&tab=places'
export function mapExtent(span:number[]) {
  const width=Math.ceil(Math.max(1200,span[1]*1.18,span[0]*1.27/1.2)/10)*10
  return {width,height:width*1.2,west:-width/2,north:width*.6}
}
