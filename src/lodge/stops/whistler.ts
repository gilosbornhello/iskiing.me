import type { Citation, Stop } from '../places'

const office = 'https://www.whistlerblackcomb.com/explore-the-resort/the-village/dining/'
const round: Citation = ['惠斯勒黑梳山 · Roundhouse',office+'roundhouse-lodge.aspx']
const rendezvous: Citation = ['惠斯勒黑梳山 · Rendezvous',office+'rendezvous.aspx']
const christine: Citation = ['惠斯勒黑梳山 · Christine’s',office+'christines.aspx']

export default {
  headline:'两座山，两处缆车上站餐厅',
  lead:'约人吃饭时，先确认大家在 Whistler 还是 Blackcomb。惠斯勒一侧找 Roundhouse，黑梳山一侧找 Rendezvous。',
  tips:'可以打开上山线，搜索 Peak 2 Peak，看清两座山之间的相对位置。跨山前先核对当天运营公告。',
  refs:[round,rendezvous],
  items:[
    {id:'roundhouse',title:'Roundhouse Lodge',kind:'food',location:'Whistler Village Gondola 上站',
      note:'位于惠斯勒山一侧的山地餐饮设施。和同伴约在这里时可说明是从村里上山的缆车顶站。',
      query:'Roundhouse Lodge Whistler Mountain',terminal:['L2',1,'Whistler Village Gondola Upper'],refs:[round]},
    {id:'peak-corner',title:'Peak Corner Coffee Bar',kind:'cafe',location:'Whistler · Roundhouse Lodge',
      note:'如果只想短暂停留，可在 Roundhouse 餐饮区查找这处咖啡吧。',
      query:'Peak Corner Coffee Bar Roundhouse Lodge Whistler',terminal:['L2',1,'Whistler Village Gondola Upper'],refs:[round]},
    {id:'rendezvous',title:'Rendezvous Lodge',kind:'food',location:'Blackcomb Gondola 上站',
      note:'位于黑梳山缆车顶站的快速用餐区。想预订桌餐，可另外查询同楼的 Christine’s。',
      query:'Rendezvous Lodge Blackcomb',terminal:['L5',1,'Blackcomb Gondola Upper'],refs:[rendezvous,christine]},
    {id:'christine',title:'Christine’s on Blackcomb',kind:'food',location:'Blackcomb · Rendezvous Lodge',
      note:'山景餐厅在 Rendezvous 楼内，与快餐区共用站区参照点。订位和到店时间请看餐厅页面。',
      query:'Christine’s on Blackcomb Whistler',terminal:['L5',1,'Blackcomb Gondola Upper'],refs:[christine]},
  ],
} satisfies Stop
