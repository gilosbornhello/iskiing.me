import type { Citation, Stop } from '../places'

const food: Citation = ['Cardrona · 餐饮与咖啡','https://cardrona-treblecone.com/mountains/cafes-restaurants']
const site: Citation = ['Cardrona · 场区介绍','https://cardrona-treblecone.com/cardrona']
const hours: Citation = ['Cardrona · 开放安排','https://cardrona-treblecone.com/mountains/opening-hours']

export default {
  headline:'山顶热巧克力，山脚咖啡',
  lead:'沿 McDougall’s 线路可以找到山顶的 Vista Bar。想在基地区等人，可按庭院附近 The Lounge 的店名搜索。Captain’s Basin 在另一片雪道。',
  tips:'雪场餐饮目录也收录 Treble Cone，查看菜单和营业安排时先确认选择的是 Cardrona。',
  refs:[site,food,hours],
  items:[
    {id:'vista',title:'Vista Bar',kind:'cafe',location:'McDougall’s Chondola 上站',
      note:'这处山景休息点有热巧克力和奶酪拼盘。上山前可先确认天气和当天开放情况。',
      query:'Vista Bar Cardrona Alpine Resort New Zealand',terminal:['L4',1,'McDougall’s Chondola'],refs:[food]},
    {id:'captain',title:'Captain’s Pizzeria',kind:'food',location:'Captain’s Basin 雪道区',
      note:'位于 Captain’s Basin 的披萨店。图钉用 Captain’s Express 下站作片区参照，具体入口请按雪场指引辨认。',
      query:'Captain’s Pizzeria Cardrona Alpine Resort',terminal:['L3',0,'Captain’s Express'],refs:[food]},
    {id:'lounge',title:'The Lounge',kind:'cafe',location:'基地区 · 庭院对面',
      note:'官方餐饮目录列有现制咖啡、热汤和甜咸点心。可以用英文原名和度假区名称一起搜索。',
      query:'The Lounge Cardrona Alpine Resort',refs:[food]},
  ],
} satisfies Stop
