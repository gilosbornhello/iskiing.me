import type { Citation, Stop } from '../places'

const peak: Citation = ['采尔马特缆车 · 冰川天堂','https://www.matterhornparadise.ch/en/experience/peaks/matterhorn-glacier-paradise']
const food: Citation = ['采尔马特缆车 · 山顶餐厅','https://www.matterhornparadise.ch/en/experience/culinary-delights/restaurant-matterhorn-glacier-paradise']
const sun: Citation = ['采尔马特旅游局 · Sunnegga','https://zermatt.swiss/en/p/buffet-bar-sunnegga-01tVj000005DoQjIAK']

export default {
  headline:'小马特洪峰看冰川，苏内加约午餐',
  lead:'冰川天堂的餐厅、观景台和冰宫集中在小马特洪峰站区。想和没有带雪具的同伴会合，也可以了解另一侧 Sunnegga 车站旁的餐厅。',
  tips:'站区标记取自索道轨迹。图上海拔对应模型中的站点，观景台和室内餐厅的高度会有差异。跨境滑行需另查雪票及两侧运营信息。',
  refs:[peak,sun],
  items:[
    {id:'paradise',title:'冰川天堂观景台',kind:'spot',location:'Klein Matterhorn · 山顶站区',
      note:'小马特洪峰的观景台和冰宫同属冰川天堂景区。先确认当天缆车与观光设施的开放安排。',
      query:'Matterhorn Glacier Paradise viewing platform Zermatt',terminal:['L1',1,'Trockener Steg - Klein Matterhorn Glacier Ride'],refs:[peak]},
    {id:'glacier',title:'冰川天堂餐厅',kind:'food',location:'Matterhorn Glacier Paradise',
      note:'山顶餐厅提供瓦莱州地方餐食，也可以点饮料和小吃。地图参照点与观景台共用。',
      query:'Restaurant Matterhorn Glacier Paradise Zermatt',terminal:['L1',1,'Trockener Steg - Klein Matterhorn Glacier Ride'],refs:[food,peak]},
    {id:'sunnegga',title:'Buffet Bar Sunnegga',kind:'food',location:'苏内加地面缆车上站旁',
      note:'从 Sunnegga 车站可以步行到店，适合与乘地面缆车上山的同伴碰面。',
      query:'Buffet Bar Sunnegga Zermatt',terminal:['L25',1,'Zermatt–Sunnegga funicular'],refs:[sun]},
  ],
} satisfies Stop
