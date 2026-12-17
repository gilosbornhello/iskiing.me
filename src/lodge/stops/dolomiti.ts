import type { Citation, Stop } from '../places'

const office = 'https://www.dolomitisuperski.com/en/experiences/services/dolomites-a-z/Alta-Badia/'
const lounge: Citation = ['Dolomiti Superski · Piz Boé',office+'Piz-Boe-Alpine-Lounge']
const cabin: Citation = ['Dolomiti Superski · Boconara',office+'Rifugio-Boconara']
const hut: Citation = ['Dolomiti Superski · Edelweiss',office+'Rifugio-Edelweiss']
const overview: Citation = ['Alta Badia · Col Alto','https://www.dolomitisuperski.com/en/outdoor~Escursione-da-Corvara-all-altipiano-Col-Alt-Pralongia_810055914~']

export default {
  headline:'在阿尔塔巴迪亚找一间山屋',
  lead:'多洛米蒂地图跨越多个山谷。这里从 Corvara 和 Colfosco 两个村庄附近选了几处山屋，可以先在上山线里搜 Boè 或 Col Alto，缩小查看范围。',
  tips:'同一个地点可能同时有意大利语、德语和拉丁语名称。预订晚餐时，记得向山屋确认交通和回程。',
  refs:[lounge,hut],
  items:[
    {id:'boe',title:'Piz Boé Alpine Lounge',kind:'food',location:'Corvara · Boè 缆车上站旁',
      note:'这间现代山屋毗邻 Boè 上站，设有休息区和不同形式的餐食服务。预约前确认具体用餐区。',
      query:'Piz Boé Alpine Lounge Corvara Alta Badia',terminal:['L9',1,'Boè'],refs:[lounge]},
    {id:'col-alto',title:'Col Alto',kind:'spot',location:'Corvara · 缆车眺望点',
      note:'从村庄上方辨认 Col Alto 站区和高原。该参照点取自缆车上站，冬季通行安排请查雪场公告。',
      query:'Col Alto Corvara Alta Badia',terminal:['L164',1,'Col Alto'],refs:[overview]},
    {id:'boconara',title:'Rifugio Boconara',kind:'food',location:'Alta Badia · Corvara',
      note:'这间山屋供应以本地食材制作的传统餐食。请按原名搜索并核对所在山谷。',
      query:'Rifugio Boconara Corvara',refs:[cabin]},
    {id:'edelweiss',title:'Rifugio Edelweiss',kind:'food',location:'Alta Badia · Colfosco',
      note:'山屋介绍列有需预订的冬季晚餐。日期和接送安排请先向店方确认。',
      query:'Rifugio Edelweiss Colfosco Alta Badia',refs:[hut]},
  ],
} satisfies Stop
