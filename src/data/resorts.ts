export type Shot={title:string,duration:number,point?:Vector,radius?:number,yaw?:number,path?:string,at?:number}
export type Chapter=Shot&{detail:string,time?:'day'|'night'|'sunset',snow?:boolean,eye?:boolean}
/** A camera follows only the selected portion of a connected line. */
export type CircuitLeg=[key:string,start:number,end:number]
export interface Resort {
  sectors?:{title:string,center:Vector,length:number,yaw:number,landmarks:Resort['landmarks']}[]
  cycle?:CircuitLeg[]
  simulation?:'air'|'tow'
  id:string
  name:string
  english:string
  region:string
  base:string
  scale:number
  center:Vector
  heading:number
  tilt:number
  elevation:number
  hero:string
  lift:string
  cover:string
  counts:[number,number,number]
  summit:{name:string, point:Vector, radius:number, yaw:number}
  highlights?:string[]
  anchors?:Record<string,number>
  landmarks:{id:string,title:string,subtitle?:string,icon:'mountain'|'cable'|'flag'|'landmark',position:Vector}[]
  tour:Shot[]
  show:Chapter[]
  sources:string
}

/** Register built exhibits only. URLs select a known id, never an arbitrary asset path.
 * The optional rich source text is authored here, not fetched from an untrusted API. */
export const resorts:Resort[] = [
  {
    id: 'yunding',
    name: '云顶滑雪公园',
    english: 'Yunding Snow Park',
    region: '河北 · 张家口 · 崇礼',
    scale: 1000,
    base: '/resorts/yunding',
    center: [58, 250, 18],
    heading: 0.14,
    tilt: 0.62,
    elevation: 2104,
    hero: '1A',
    lift: '1',
    cover:'/preview.jpg',
    counts:[32,5,6],
    summit:{name:'金花阁',point:[426,541,-985],radius:203,yaw:-.48},
    tour:[
      {title:'云顶大酒店',duration:9,point:[-108,164,935],radius:442,yaw:-2.85},
      {title:'坐吊箱上山',duration:14,path:'L1',at:.16},
      {title:'山顶 · 金花阁',duration:10,point:[426,542,-985],radius:251,yaw:-.78},
      {title:'穿过曼陀罗',duration:16,path:'1A',at:.24},
      {title:'U 型池腾空',duration:15,path:'HP',at:.067},
      {title:'连续跳台',duration:14,path:'SS',at:.448},
      {title:'雪林之间',duration:13,path:'22D',at:.62},
      {title:'俯瞰云顶',duration:12},
    ],
    show:[
      {title:'云顶滑雪公园',detail:'河北 · 崇礼　/　1 ∶ 1000',duration:11},
      {title:'坐上红色吊箱',detail:'1 号混合索道',duration:11,path:'L1',at:.084},
      {title:'穿过林带',detail:'1 号索道　/　乘客视角',duration:10,path:'L1',at:.625,eye:true},
      {title:'山顶的金花阁',detail:'主峰海拔 2,104 米',duration:9,point:[426,542,-985],radius:221,yaw:-.86},
      {title:'雪绒花',detail:'5A　/　初级道',duration:11,path:'5A',at:.158},
      {title:'曼陀罗',detail:'1A　/　中级道',duration:12,path:'1A',at:.087},
      {title:'沿雪道滑行',detail:'1A　/　滑手视角',duration:10,path:'1A',at:.224,eye:true},
      {title:'银莲花',detail:'6E　/　高级道',duration:10,path:'6E',at:.135},
      {title:'U 型场地',detail:'单板　/　两侧槽壁交替腾空',duration:14,path:'HP',at:.065},
      {title:'坡面障碍技巧',detail:'长城雪墙　/　连续跳台',duration:20,path:'SS',at:.411},
      {title:'平行大回转',detail:'单板　/　红蓝旗门',duration:11,path:'PGS',at:.197},
      {title:'雪上技巧',detail:'双板　/　雪包与跳台',duration:10,path:'MO',at:.118},
      {title:'障碍追逐',detail:'四人双板　/　波浪弯道',duration:10,path:'SX',at:.181},
      {title:'空中技巧',detail:'助滑　/　翻转与落地',duration:9,path:'AE',at:.278},
      {title:'黄昏的山脚',detail:'云顶大酒店',duration:10,point:[-108,164,935],radius:408,yaw:-2.85,time:'sunset'},
      {title:'暮色缆车',detail:'1 号混合索道',duration:10,path:'L1',at:.064,time:'sunset'},
      {title:'灯光下的曼陀罗',detail:'1A　/　夜场模拟',duration:12,path:'1A',at:.235,time:'night',snow:true},
      {title:'云顶入夜',detail:'崇礼　/　微缩雪场',duration:12,time:'night'},
    ],
    sources:`<p>以<a href="https://www.chonglihuaxue.com/info.asp?id=239" target="_blank" rel="noopener">2026–27 雪季参数表</a>逐条列出的 32 条大众道为索引。<a href="https://www.secretgardenresorts.com/cp/?lang=zh-cn" target="_blank" rel="noopener">雪场概况</a>和<a href="https://www.secretgardenresorts.com/gywm/?lang=zh-cn" target="_blank" rel="noopener">官网介绍</a>另有 41 条和 45 条的统计。6 处竞技场地与部分大众道共用坡面，其中障碍追逐分双板、单板两线。另标注 1 条地图记录的无编号雪包练习坡。</p>
    <p>1G、6O 走向按图推定。6K 和 6L 仅绘制连接段。1A、22A 含共用下段。模型长度和落差按重建轨迹估算。可与<a href="https://interstar-ids.com/xuechang/yunding" target="_blank" rel="noopener">另一份分段目录</a>对照。</p>
    <p>竞技场地参考<a href="https://www.olympic.sk/sites/default/files/field_media_file/2021-12/Freestyle%20Skiing%26Snowboard-Team%20Leaders%27%20Guide.pdf#page=81" target="_blank" rel="noopener">冬奥竞赛区图第 81 页</a>。<a href="https://www.olympedia.org/results/19020142" target="_blank" rel="noopener">U 型场地</a>、<a href="https://www.olympedia.org/results/19020670" target="_blank" rel="noopener">平行大回转</a>和追逐赛道的<a href="https://www.olympedia.org/results/19020062" target="_blank" rel="noopener">双板</a>与<a href="https://www.olympedia.org/results/19020790" target="_blank" rel="noopener">单板</a>及<a href="https://www.olympedia.org/results/19020056" target="_blank" rel="noopener">空中技巧</a>参数取自北京冬奥会赛事记录。</p>
    <p>夜场灯光参考<a href="https://www.ridgetide.cn/maps/yunding/" target="_blank" rel="noopener">公开夜场图</a>，包括 1 号和 22 号索道周边。灯位为模型布景。</p>`,
    highlights:['L1','L6','L22','1A','6A','22D','22E','3A','5A','8D','22A','6E','1E','HP','SS','AE'],
    anchors:{
      '1A':.31,'22A':.18,'6D':.23,SS:.69,PGS:.46,'6C':.29,'6A':.44,SX:.625,SBX:.55,
      '6E':.25,HP:.69,'6B':.58,'6F':.37,AE:.62,'8C':.56,
    },
    landmarks: [
      { id: 'summit', title: '金花阁', subtitle: '2,104 m', icon: 'mountain', position: [427, 555, -985] },
      { id: 'L22', title: '22 号索道', icon: 'cable', position: [-807, 303, 228] },
      { id: 'HP', title: 'U 型场地', icon: 'flag', position: [1078, 347, -275] },
      { id: 'L1', title: '1 号索道', icon: 'cable', position: [-85, 180, 787] },
    ],
  },
]

export const findResort=(id:string|null)=>resorts.find(entry=>entry.id===id)??resorts[0]
export let resort=findResort(typeof location==='undefined'?null:new URLSearchParams(location.search).get('resort'))

export function useResort(entry:Resort){resort=entry}

export const levels = {
  easy: { title: '初级', color: '#00a86b', symbol: 'circle' },
  intermediate: { title: '中级', color: '#1472e7', symbol: 'square' },
  advanced: { title: '高级', color: '#162a3d', symbol: 'diamond' },
  park: { title: '竞技场地', color: '#f15a29', symbol: 'triangle' },
  lift: { title: '索道', color: '#eb4e30', symbol: 'line' },
}
export type Level = keyof typeof levels
export type Category = Level | 'all'
export type Vector = [number, number, number]
export interface Run {
  id: string
  name: string
  level: Exclude<Level, 'lift'>
  points: Vector[]
  length: number | null
  modelLength: number
  angle: number | null
  width: number | null
  corridor: number
  top: number
  bottom: number
  source: 'survey' | 'shared' | 'estimated' | 'partial' | 'event' | 'practice'
  variantOf?: string
  gates?: {first:number,last:number,count:number,lane:number,offset:number}
  passages?: [number,number,number,number,number][]
  timing?: { rate:number, start:number[] }
  guestCount?: number
  stopBefore?: number
  note: string
  osm: number[]
}
export interface Lift {
  id: string
  type: 'mixed' | 'bubble' | 'chair'
  flight?: boolean
  gondola?: boolean
  surface?: boolean
  label?: string
  name: string
  count: number
  seats: number
  length: number | null
  drop: number | null
  cabinSpeed: number
  sheaves?: number[]
  upEnd: number
  upSamples: number
  loop: Vector[]
}
export interface Jump {
  route: string
  d: number
  height: number
  run: number
  landing: number
  vx?: number
  angleDeg?: number
  inRun?: number
}
export interface Atlas {
  version: number
  datum: number
  locator?: { west:number, north:number, width:number, height:number }
  routes: Run[]
  lifts: Lift[]
  carpets: Vector[][]
  jumps: Jump[]
  kickers: [number,number,number,number,number,number][]
  pipePlan: number
  lamps: Vector[]
}
export type Item = Run | Lift
export const isLift = (item: Item): item is Lift => 'loop' in item
export const itemKey = (item: Item) => isLift(item) ? 'L' + item.id : item.id
export const itemLevel = (item: Item): Level => isLift(item) ? 'lift' : item.level
export const publicItems = (a: Atlas): Item[] => [...a.routes, ...a.lifts.filter(l => l.id !== 'T')]
export const isPublic = (run: Run) => run.level !== 'park' && run.source !== 'practice'
export const keyOf = (item: Item) => isLift(item) ? item.name : item.level === 'park'||item.source==='practice' ? item.name : item.id + ' ' + item.name
export const liftType = (item: Lift) => item.label || (item.type === 'mixed' ? '6 人吊箱与吊椅混合' : item.seats + ' 人' + (item.type === 'bubble' ? '防风罩吊椅' : '开放式吊椅'))
export const quality = { survey: '公开线形', estimated: '推定走向', partial: '仅连接段', shared: '含共用段', event: '赛道复原', practice: '无编号练习坡' }
