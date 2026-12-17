import type { Citation, Stop } from '../places'

const restaurants: Citation = ['Åre Sweden · 山间餐厅地图册','https://aresweden.com/en/eat-and-drink/eat-out/']
const tourism: Citation = ['SkiStar · 奥勒餐饮','https://www.skistar.com/en/ski-destinations/are/winter-in-are/mat-och-noje/']

export default {
  headline:'在奥勒找一处雪道旁的暖屋',
  lead:'想在山间喝咖啡，可以先找 Hummelliften 上站。也可以从镇上沿 Bergbanan 地面缆车，在 Fjällgården 一带会合。',
  tips:'地名里的 Å 和 ä 可以输入普通的 a 来搜索。山上餐厅的营业时段可能随索道调整。',
  refs:[restaurants,tourism],
  items:[
    {id:'hummel',title:'Hummelstugan',kind:'food',location:'Hummelliften 上站',
      note:'山间小屋供应柴火披萨、家常菜和咖啡点心。乘 Hummelliften 时可留意上站附近的店招。',
      query:'Hummelstugan Åre',terminal:['L29',1,'Å32 - Hummelliften'],refs:[restaurants]},
    {id:'basecamp',title:'BaseCamp Åreskutan',kind:'cafe',location:'Kabinbanan 山顶站内',
      note:'想短暂停靠，可以在山顶站楼里找这处简餐与饮品服务点。山顶站与实际山峰是两个位置。',
      query:'BaseCamp Åreskutan Åre',terminal:['L1',1,'Å29 - Kabinbanan'],refs:[restaurants]},
    {id:'fjallgarden',title:'Fjällgården',kind:'hotel',location:'Bergbanan 上站片区',
      note:'酒店和餐厅在地面缆车上站、Fjällgårdsexpressen 下站附近。图钉标在后者的下站。',
      query:'Hotell Fjällgården Åre',terminal:['L16',0,'Å34 - Fjällgårdsexpressen'],refs:[restaurants]},
  ],
} satisfies Stop
