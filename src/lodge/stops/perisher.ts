import type { Citation, Stop } from '../places'

const guide: Citation = ['Perisher · 餐厅与咖啡馆','https://www.perisher.com.au/resort-info/know-perisher/restaurants-and-cafe-guide']
const cafe: Citation = ['Perisher · Mid-Station','https://www.perisher.com.au/resort-info/know-perisher/restaurants-and-cafe-guide/mid-station-cafe-restaurant']

export default {
  headline:'在不同山脚找补给',
  lead:'Front Valley、Mt Perisher、Guthega 和 Blue Cow 是不同的片区。若同伴只记得餐厅名称，先看下方英文位置，再约具体的站点。',
  tips:'部分窗口只在特定时段营业。Blue Cow Terminal 上下层有不同餐饮点，集合时还要确认楼层。',
  refs:[guide],
  items:[
    {id:'mid',title:'Mid-Station Café',kind:'cafe',location:'Perisher Quad Express 中站',
      note:'中途休息时可以点咖啡、华夫饼和甜甜圈。轨迹只有上下站，暂不把中站推算为线路中点。',
      query:'Mid-Station Café Restaurant Perisher Quad Express',refs:[cafe,guide]},
    {id:'eyre',title:'Eyre Kiosk',kind:'food',location:'Mt Perisher · Eyre T-Bar 下站',
      note:'Eyre 拖牵下站附近的餐饮窗口，营业时段请查看雪场餐饮指南。',
      query:'Eyre Kiosk Mt Perisher',terminal:['L7',0,'Eyre T-Bar'],refs:[guide]},
    {id:'burning',title:'Burning Log Restaurant',kind:'food',location:'Guthega · Blue Calf T-Bar 下站',
      note:'这家店在 Guthega 片区的 Blue Calf 拖牵附近。名称相似的 Blue Cow 是另一个区域。',
      query:'Burning Log Restaurant Guthega Perisher',terminal:['L21',0,'Blue Calf T-Bar'],refs:[guide]},
    {id:'bluecow',title:'Blue Cow Bistro',kind:'food',location:'Blue Cow Terminal 上层',
      note:'在 Blue Cow 站楼上层寻找餐厅，下层另有 Subarista Café。搜索时可使用站楼名称。',
      query:'Blue Cow Bistro Blue Cow Terminal Perisher',refs:[guide]},
  ],
} satisfies Stop
