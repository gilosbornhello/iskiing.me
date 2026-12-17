import type { Citation, Stop } from '../places'

const ski: Citation = ['66 滑雪 · 东西区与索道','https://66ski.com/pages/guides/hemuguide.html']
const summit: Citation = ['国家体育总局 · 山地服务设施','https://www.sport.gov.cn/n14471/n14502/n14536/c24875558/content.html']
const hotel: Citation = ['希尔顿 · 位置与住宿','https://www.hilton.com.cn/altayhemu']
const kitchen: Citation = ['希尔顿 · 餐厅与大堂吧','https://www.hilton.com.cn/zh-CN/hotel/altay/hilton-altay-aathihi/dining3815.html']

export default {
  headline:'云霄峰下，先分清东西区',
  lead:'相约山脚时，告诉同伴是东区还是西区。地图里可从东区的 1 号索道向高处看，也可先找到西区 3 号索道附近的雪具大厅。',
  tips:'两边大厅相隔一段距离。预约接驳或租还装备前，核对订单上的服务点和回程安排。山顶设施与云霄峰观光安排以当季公告为准。',
  refs:[summit,ski],
  items:[
    {id:'west',title:'西区雪具大厅',kind:'service',location:'3 号索道下站片区',
      note:'适合作为西区集合的参照物。大厅外有魔毯区，图钉取自 3 号索道下站。',
      query:'吉克普林滑雪场 西区雪具大厅',terminal:['L5',0,'3号索道'],refs:[ski,hotel]},
    {id:'summit',title:'云霄峰',kind:'spot',location:'高山站区 · 观光参照',
      note:'从东区缆车往上看，顶端两条上山线在同一山脊附近结束。图钉标示山顶站区，实际峰顶和观景区请按现场标志辨认。',
      query:'禾木吉克普林 云霄峰',terminal:['L1',1,'7号索道'],refs:[summit,ski]},
    {id:'kitchen',title:'厨艺全日制餐厅',kind:'food',location:'阿勒泰禾木希尔顿酒店',
      note:'酒店在西区大厅南侧约 200 米。订餐前向酒店确认当日餐段及是否对外开放。',
      query:'阿勒泰禾木希尔顿酒店 厨艺全日制餐厅',refs:[kitchen,hotel]},
    {id:'lobby',title:'思 · 大堂吧',kind:'cafe',location:'阿勒泰禾木希尔顿酒店',
      note:'赶车前可询问酒店大堂吧的外带选项。请按酒店名称确认目的地。',
      query:'阿勒泰禾木希尔顿酒店 思大堂吧',refs:[kitchen]},
  ],
} satisfies Stop
