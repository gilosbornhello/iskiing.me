import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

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

export const translations: Lexicon = {
  "Whistler Village Gondola 上站": ["Whistler Village Gondola upper station","Whistler Village Gondola 山頂駅","Estación superior de Whistler Village Gondola","محطة Whistler Village Gondola العليا"],
  "Blackcomb Gondola 上站": ["Blackcomb Gondola upper station","Blackcomb Gondola 山頂駅","Estación superior de Blackcomb Gondola","محطة Blackcomb Gondola العليا"],
  "惠斯勒黑梳山 · Roundhouse": ["Whistler Blackcomb · Roundhouse","ウィスラー・ブラッコム · Roundhouse","Whistler Blackcomb · Roundhouse","ويسلر بلاك كومب · Roundhouse"],
  "惠斯勒黑梳山 · Rendezvous": ["Whistler Blackcomb · Rendezvous","ウィスラー・ブラッコム · Rendezvous","Whistler Blackcomb · Rendezvous","ويسلر بلاك كومب · Rendezvous"],
  "惠斯勒黑梳山 · Christine’s": ["Whistler Blackcomb · Christine’s","ウィスラー・ブラッコム · Christine’s","Whistler Blackcomb · Christine’s","ويسلر بلاك كومب · Christine’s"],
  "两座山，两处缆车上站餐厅": ["Two mountains, two gondola-top restaurants","2つの山とゴンドラ山頂駅のレストラン","Dos montañas, dos restaurantes al final del telecabina","جبلان ومطعمان عند محطتَي التلفريك العلويتين"],
  "约人吃饭时，先确认大家在 Whistler 还是 Blackcomb。惠斯勒一侧找 Roundhouse，黑梳山一侧找 Rendezvous。": ["Before meeting for lunch, check which mountain everyone is on. Look for Roundhouse on Whistler or Rendezvous on Blackcomb.","ランチの前に皆がどちらの山にいるか確認しましょう。ウィスラー側は Roundhouse、ブラッコム側は Rendezvous が目印です。","Antes de quedar para comer, confirma en qué montaña está cada persona. Busca Roundhouse en Whistler o Rendezvous en Blackcomb.","قبل اللقاء للغداء تأكد من الجبل الذي يوجد فيه كل شخص. ابحث عن Roundhouse في ويسلر أو Rendezvous في بلاك كومب."],
  "可以打开上山线，搜索 Peak 2 Peak，看清两座山之间的相对位置。跨山前先核对当天运营公告。": ["Open the lift list and search for Peak 2 Peak to see how the mountains line up. Check the day’s operating notices before crossing.","リフト一覧で Peak 2 Peak を検索すると、2つの山の位置関係がわかります。山を移る前に当日の運行情報をご確認ください。","Abre la lista de remontes y busca Peak 2 Peak para ubicar ambas montañas. Consulta los avisos del día antes de cruzar.","افتح قائمة المصاعد وابحث عن Peak 2 Peak لمعرفة موقع الجبلين. راجع إعلانات التشغيل اليومية قبل العبور."],
  "位于惠斯勒山一侧的山地餐饮设施。和同伴约在这里时可说明是从村里上山的缆车顶站。": ["A dining spot on Whistler Mountain. When meeting here, mention the upper station of the gondola from the village.","ウィスラー山側のレストラン。待ち合わせの際は、村から上がるゴンドラの山頂駅と伝えるとわかりやすいです。","Zona de restauración en Whistler. Para quedar aquí, indica la estación superior del telecabina que sube desde el pueblo.","مكان لتناول الطعام على جبل ويسلر. عند تحديد موعد هنا اذكر المحطة العليا للتلفريك القادم من القرية."],
  "如果只想短暂停留，可在 Roundhouse 餐饮区查找这处咖啡吧。": ["For a quick break, look for this coffee bar in the Roundhouse dining area.","ひと休みには Roundhouse の飲食エリアにあるこのコーヒーバーを探してみましょう。","Para una pausa breve, busca este café en la zona de restaurantes de Roundhouse.","لاستراحة قصيرة ابحث عن هذا المقهى في منطقة مطاعم Roundhouse."],
  "位于黑梳山缆车顶站的快速用餐区。想预订桌餐，可另外查询同楼的 Christine’s。": ["Quick dining at the upper Blackcomb gondola station. For table service, check reservations at Christine’s in the same building.","ブラッコムのゴンドラ山頂駅にある軽食エリア。テーブルサービスをご希望なら、同じ建物の Christine’s で予約をご確認ください。","Comida rápida en la estación superior del telecabina de Blackcomb. Para servicio de mesa, consulta las reservas de Christine’s en el mismo edificio.","وجبات سريعة في محطة تلفريك بلاك كومب العليا. لخدمة على الطاولة استعلم عن الحجز في Christine’s في المبنى نفسه."],
  "山景餐厅在 Rendezvous 楼内，与快餐区共用站区参照点。订位和到店时间请看餐厅页面。": ["This mountain-view restaurant inside Rendezvous shares a map pin with the quick-service area. Check its website for bookings and arrival times.","Rendezvous 館内にある山を望むレストラン。軽食エリアと同じ駅が地図の目印です。予約と来店時刻は店舗のサイトでご確認ください。","Este restaurante con vistas está en Rendezvous y comparte marcador con la zona de comida rápida. Consulta las reservas y la hora de llegada en su web.","يقع هذا المطعم المطل على الجبال داخل Rendezvous ويشترك مع منطقة الوجبات السريعة في العلامة على الخريطة. راجع موقعه للحجز ومعرفة وقت الوصول."],
}
