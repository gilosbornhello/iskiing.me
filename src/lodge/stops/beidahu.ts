import type { Citation, Stop } from '../places'

const official: Citation = ['北大湖 · 度假区商业与酒店','https://www.beidahu.com/business.html']
const meal: Citation = ['北大湖 · 地中海餐厅','https://www.beidahu.com/hotel_1/6.html']
const local: Citation = ['66 滑雪 · 山脚片区实地攻略','https://66ski.com/pages/guides/beidahuguide.html']

export default {
  headline:'从奥体中心找山脚补给',
  lead:'先在地图上辨认 C、E、G 索道下站。想和同伴吃饭，可以约在这片基地区。住在 H 索或 J 索附近，出门时再确认各自酒店的滑雪入口。',
  tips:'餐饮和住宿地点采用度假区目录，站区关系参考往季实地攻略。酒店餐厅可能对住客和访客提供不同服务。',
  refs:[official,local],
  items:[
    {id:'olympic',title:'奥体中心',kind:'service',location:'山脚服务区 · C、E、G 索一带',
      note:'可在基地区寻找休息和餐饮服务。图钉取自 C 索下站，用来辨认这片区域。',
      query:'吉林北大湖滑雪度假区 奥体中心',terminal:['L12',0,'C'],refs:[local,official]},
    {id:'commune',title:'COMMUNE 幻师',kind:'food',location:'奥体中心片区',
      note:'度假区收录的自选餐酒吧，适合结束滑行后聚餐。店铺位置参考往季攻略，请核对当前楼层。',
      query:'北大湖滑雪度假区 COMMUNE 幻师',terminal:['L12',0,'C'],refs:[official,local]},
    {id:'time',title:'北美时光度假酒店',kind:'hotel',location:'H 索下站片区',
      note:'从山脚看 H 索，可找到酒店所在片区。把酒店入口与雪道入口分开核对，尤其是携带大件行李时。',
      query:'吉林北大湖 北美时光度假酒店',terminal:['L11',0,'H'],refs:[official,local]},
    {id:'med',title:'地中海餐厅',kind:'food',location:'Club Med 北大湖度假村',
      note:'北大湖度假区将该餐厅列在 Club Med 名下。到访前请确认预订方式与住客用餐权益。',
      query:'吉林北大湖 Club Med 地中海餐厅',refs:[meal]},
  ],
} satisfies Stop
