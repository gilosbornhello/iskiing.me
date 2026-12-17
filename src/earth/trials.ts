import { url } from './geo'

export interface Selection{
  label:string
  caption:string
  resort:string
  route:string
  camera:string
  time:'day'|'night'|'sunset'
  gear:'board'|'skis'
  at:number
  skill?:'carve'|'short'|'leaf'|'race'|'extreme'|'parallel'
  snow?:boolean
}
export const scenes:Selection[]=[
  {label:'禾木 · 喀纳斯道',caption:'落日长坡',resort:'hemu',route:'W6',camera:'chase',gear:'skis',time:'sunset',at:.14},
  {label:'云顶 · 花锚夜滑',caption:'灯下穿行',resort:'chongli',route:'1C',camera:'eye',gear:'skis',time:'night',at:.17},
  {label:'云顶 · U 型池',caption:'半管槽壁',resort:'yunding',route:'HP',camera:'side',gear:'board',time:'day',at:.22},
  {label:'惠斯勒 · 日落山脊',caption:'林间夕照',resort:'whistler',route:'R02',camera:'edge',gear:'board',time:'sunset',at:.23},
  {label:'深圳 · 室内雪馆',caption:'室内滑道',resort:'qianhai',route:'R01',camera:'eye',gear:'skis',time:'day',at:.02},
  {label:'万龙 · 金龙道',caption:'陡坡回转',resort:'wanlong',route:'07',camera:'chase',gear:'skis',time:'day',at:.14},
  {label:'采尔马特 · 高山雪原',caption:'高山开阔地',resort:'zermatt',route:'69',camera:'eye',gear:'skis',time:'day',at:.36},
  {label:'二世古 · 灯下夜滑',caption:'雪夜追风',resort:'niseko',route:'R01',camera:'edge',gear:'board',time:'night',at:.28,snow:true},
  {label:'奥勒 · 北境森林',caption:'北欧林线',resort:'are',route:'49',camera:'eye',gear:'skis',time:'day',at:.40},
  {label:'卡德罗纳 · 南岛',caption:'南半球雪谷',resort:'cardrona',route:'R03',camera:'side',gear:'board',time:'sunset',at:.32},
  {label:'雪谷 · 安第斯山脉',caption:'山谷降雪',resort:'valle-nevado',route:'R01',camera:'chase',gear:'skis',time:'day',at:.28,snow:true},
  {label:'非洲 · 莱索托高原',caption:'高原雪道',resort:'afriski',route:'R01',camera:'orbit',gear:'board',time:'sunset',at:.17}
]
export const skills:Selection[]=[
  {label:'双板平行式',caption:'意大利 · 多洛米蒂',resort:'dolomiti',route:'01',gear:'skis',camera:'eye',at:.38,skill:'parallel',time:'day'},
  {label:'单板刻滑',caption:'日本 · 二世古联合',resort:'niseko',route:'R02',gear:'board',camera:'side',at:.18,skill:'carve',time:'day'},
  {label:'双板小回转',caption:'加拿大 · 惠斯勒',resort:'whistler',route:'R03',gear:'skis',camera:'chase',at:.22,skill:'short',time:'day'},
  {label:'单板落叶飘',caption:'新疆 · 吉克普林',resort:'hemu',route:'W6',gear:'board',camera:'edge',at:.32,skill:'leaf',time:'day'},
  {label:'双板竞技',caption:'吉林 · 北大湖',resort:'beidahu',route:'R01',gear:'skis',camera:'front',at:.31,skill:'race',time:'day'},
  {label:'单板极限刻滑',caption:'崇礼 · 太舞',resort:'thaiwoo',route:'R02',gear:'board',camera:'front',at:.24,skill:'extreme',time:'day'}
]
export function start(t:Selection){
  const {resort,route,gear,time,at,skill,snow,camera}=t
  return url('play',resort,{route,gear,time,at,skill,snow,camera,auto:1,paused:0})
}
