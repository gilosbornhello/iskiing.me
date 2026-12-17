import type { Citation, Stop } from '../places'

const food: Citation = ['Vail Mountain · 山上餐饮','https://www.vail.com/explore-the-resort/during-your-stay/dining.aspx']
const tenth: Citation = ['Vail Mountain · The 10th','https://www.vail.com/explore-the-resort/during-your-stay/dining/the-10th.aspx']
const visit: Citation = ['Vail Mountain · 营业安排','https://www.vail.com/explore-the-resort/about-the-resort/hours-of-operation.aspx']

export default {
  headline:'从两条吊厢线选择山景午餐',
  lead:'Gondola One 到达 Mid Vail。另一侧的 Eagle Bahn Gondola 通往 Eagle’s Nest。先看清吊厢线的名字，再约山上的碰面地点。',
  tips:'The 10th 提供桌餐，雪场建议提前预订。各餐厅和索道的营业时段分开公布。',
  refs:[food,visit],
  items:[
    {id:'tenth',title:'The 10th',kind:'food',location:'Gondola One 上站 · Mid Vail 对面',
      note:'山上桌餐，预订前请核对季节菜单和上山方式。图钉与 Mid Vail 共用站区。',
      query:'The 10th Vail Mountain',terminal:['L1',1,'Gondola One'],refs:[tenth,food]},
    {id:'mid-vail',title:'Mid Vail',kind:'spot',location:'Gondola One 上站',
      note:'在这处餐饮与观景区可以看到 Gore Range。短暂停靠或约同伴集合时可用 Mid Vail 作参照。',
      query:'Mid Vail Mountain Dining',terminal:['L1',1,'Gondola One'],refs:[food]},
    {id:'eagle',title:'Eagle’s Nest Marketplace',kind:'food',location:'Eagle Bahn Gondola 上站',
      note:'山顶午餐区可眺望 Mount of the Holy Cross。与 Gondola One 顶站的餐厅相隔一段距离。',
      query:'Eagle’s Nest Marketplace Vail Colorado',terminal:['L2',1,'Eagle Bahn Gondola'],refs:[food]},
  ],
} satisfies Stop
