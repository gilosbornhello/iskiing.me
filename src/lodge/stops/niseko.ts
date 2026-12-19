import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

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

export const translations: Lexicon = {
  "Ace 山脚 · ALPEN NODE": ["Base of Ace · ALPEN NODE","エース山麓駅 · ALPEN NODE","Base de Ace · ALPEN NODE","قاعدة تلفريك Ace · ALPEN NODE"],
  "比罗夫的两条缆车，两处午餐": ["Two gondolas, two lunch stops in Hirafu","ひらふのゴンドラ2本とランチスポット","Dos telecabinas y dos paradas para comer en Hirafu","تلفريكان ومحطتان للغداء في هيرافو"],
  "从 Ace 上站看羊蹄山，或去 King 上站附近吃一碗热面。两处都在 Grand Hirafu，和同伴会合时记得说明缆车名称。": ["Enjoy views of Mount Yotei from the top of Ace or a hot bowl of noodles near the upper King station. Both are in Grand Hirafu. Tell your group which gondola to meet at.","エース山頂駅で羊蹄山を眺めたり、キング山頂駅近くで温かい麺を味わったり。どちらもグラン・ヒラフなので、待ち合わせにはゴンドラの名前を伝えましょう。","Admira el monte Yotei desde la estación superior de Ace o toma unos fideos calientes cerca de la de King. Ambas están en Grand Hirafu. Especifica el telecabina al quedar con tu grupo.","استمتع بإطلالة على جبل يوتي من أعلى تلفريك Ace أو بطبق ساخن من المعكرونة قرب محطة King العليا. كلاهما في غراند هيرافو، فحدّد للمجموعة اسم التلفريك عند اللقاء."],
  "在地图里搜“エース”或“King”，可以对照上下站。营业情况、点单截止时间和开放入口请查看雪场当天公告。": ["Search the map for “エース” or “King” to compare the upper and lower stations. Check today’s resort notices for opening hours, last orders and entrances.","地図で「エース」か「King」を検索し、山頂駅と山麓駅を確認しましょう。営業状況、ラストオーダー、利用できる入口は当日の案内をご覧ください。","Busca «エース» o «King» en el mapa para comparar las estaciones inferior y superior. Consulta los avisos del día sobre horarios, últimos pedidos y entradas abiertas.","ابحث في الخريطة عن «エース» أو «King» لمقارنة المحطات العليا والسفلى. راجع إعلانات اليوم لمعرفة ساعات العمل وموعد آخر طلب والمداخل المفتوحة."],
  "Ace Gondola 上站二层": ["Ace Gondola · Upper station, 2F","エースゴンドラ山頂駅2階","Ace Gondola · Planta 2 de la estación superior","تلفريك Ace · الطابق الثاني بالمحطة العليا"],
  "面向羊蹄山的山景餐厅，提供咖啡、现烤面包和北海道食材制作的餐点。": ["With views of Mount Yotei, the restaurant serves coffee, freshly baked bread and dishes made with Hokkaido ingredients.","羊蹄山を望むレストラン。コーヒー、焼きたてのパン、北海道産食材を使った料理が楽しめます。","Con vistas al monte Yotei, el restaurante sirve café, pan recién horneado y platos con ingredientes de Hokkaido.","يطل المطعم على جبل يوتي ويقدم القهوة والخبز الطازج وأطباقًا بمكونات من هوكايدو."],
  "King Gondola 上站附近": ["Near the upper King Gondola station","キングゴンドラ山頂駅付近","Cerca de la estación superior de King Gondola","قرب محطة تلفريك King العليا"],
  "适合滑行间歇的热餐，官网列有面食、盖饭和小菜。图钉指向缆车上站片区。": ["A hot meal between runs. The resort lists noodles, rice bowls and sides. The pin marks the upper station area.","滑走の合間に温かい食事を。公式サイトには麺類、丼もの、サイドメニューが掲載されています。ピンは山頂駅付近を示します。","Para comer algo caliente entre bajadas. La web de la estación incluye fideos, boles de arroz y acompañamientos. El marcador señala la zona de la estación superior.","استراحة لوجبة ساخنة بين الجولات. يعرض موقع المنتجع أطباق المعكرونة والأرز والمقبلات. تشير العلامة إلى محيط المحطة العليا."],
  "这家餐厅设在 Ace 缆车山脚的 ALPEN NODE，设有酿造设施。和住在村里的同伴约饭时可先搜这座建筑。": ["This restaurant has its own brewery in ALPEN NODE at the base of Ace. Search for the building when meeting friends staying in the village.","エースゴンドラ山麓の ALPEN NODE にある醸造設備付きのレストラン。村に泊まる仲間との待ち合わせには建物名で検索してみましょう。","Este restaurante con cervecería propia está en ALPEN NODE, al pie de Ace. Busca el edificio para quedar con quienes se alojan en el pueblo.","يضم المطعم مصنع جعة في مبنى ALPEN NODE عند قاعدة تلفريك Ace. ابحث عن المبنى للقاء أصدقائك المقيمين في القرية."],
  "Grand Hirafu · 冬季餐厅": ["Grand Hirafu · Winter dining","グラン・ヒラフ · 冬のレストラン","Grand Hirafu · Restaurantes de invierno","غراند هيرافو · مطاعم الشتاء"],
}
