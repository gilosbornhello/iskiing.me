import type { Citation, Stop } from '../places'

const dining: Citation = ['Grand Hirafu · 冬季餐厅','https://www.grand-hirafu.jp/snow/restaurants/']
const lunch: Citation = ['Grand Hirafu · King Bell','https://www.grand-hirafu.jp/snow/restaurants/king-bell/']

export default {
  headline:'比罗夫的两条缆车，两处午餐',
  lead:'从 Ace 上站看羊蹄山，或去 King 上站附近吃一碗热面。两处都在 Grand Hirafu，和同伴会合时记得说明缆车名称。',
  tips:'在地图里搜“エース”或“King”，可以对照上下站。营业情况、点单截止时间和开放入口请查看雪场当天公告。',
  refs:[dining],
  items:[
    {id:'nest',title:'NEST813',kind:'cafe',location:'Ace Gondola 上站二层',
      note:'面向羊蹄山的山景餐厅，提供咖啡、现烤面包和北海道食材制作的餐点。',
      terminal:['L4',1,'エースゴンドラ'],query:'NEST813 Niseko Tokyu Grand Hirafu',refs:[dining]},
    {id:'king',title:'King Bell',kind:'food',location:'King Gondola 上站附近',
      note:'适合滑行间歇的热餐，官网列有面食、盖饭和小菜。图钉指向缆车上站片区。',
      terminal:['L3',1,'King Gondola'],query:'King Bell Hut Grand Hirafu Niseko',refs:[lunch,dining]},
    {id:'powderhood',title:'POWDERHOOD',kind:'food',location:'Ace 山脚 · ALPEN NODE',
      note:'这家餐厅设在 Ace 缆车山脚的 ALPEN NODE，设有酿造设施。和住在村里的同伴约饭时可先搜这座建筑。',
      terminal:['L4',0,'エースゴンドラ'],query:'POWDERHOOD Restaurant Taproom ALPEN NODE Hirafu',refs:[dining]},
  ],
} satisfies Stop
