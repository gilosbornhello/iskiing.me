import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const zero: Citation = ['Valle Nevado · Bajo Zero','https://www.vallenevado.com/es/restaurant/bajo-zero/']
const transport: Citation = ['Valle Nevado · 缆车与票务','https://www.vallenevado.com/es/montana/ski/tickets-y-cuponeras/']
const base: Citation = ['Valle Nevado · 山地餐厅','https://www.vallenevado.com/es/montana/servicios-invierno/restaurantes-de-pista/']
const meal: Citation = ['Valle Nevado · La Fourchette','https://www.vallenevado.com/es/restaurant/la-fourchette/']

export default {
  headline:'在安第斯山看两端的露台',
  lead:'Valle Nevado 的山脚广场和半山餐厅由吊厢线相连。地图把这条线记作 Bajo Cero，餐厅使用的是 Bajo Zero。',
  tips:'订餐时核对西班牙语店名和山脚、半山的位置。计划乘缆车观光，请另查适用票种和回程时间。',
  refs:[base,transport],
  items:[
    {id:'zero',title:'Bajo Zero',kind:'food',location:'半山 · 吊厢线上站附近',
      note:'可以在半山露台休息，菜单有三明治、披萨和果汁。地图参照物是从基地区上来的吊厢线。',
      query:'Bajo Zero Valle Nevado Chile',terminal:['L4',1,'Bajo Cero'],refs:[zero,transport]},
    {id:'montanes',title:'El Montañés',kind:'food',location:'山脚 · Plaza La Góndola',
      note:'雪场往季餐饮介绍将这家店列在吊厢广场，供应烤物、披萨和小食。请核对本季营业情况。',
      query:'El Montañés Plaza La Góndola Valle Nevado',terminal:['L4',0,'Bajo Cero'],refs:[base,transport]},
    {id:'fourchette',title:'La Fourchette',kind:'food',location:'Valle Nevado 度假区',
      note:'法式餐厅。雪场网页提供餐饮介绍，当前未核实店铺坐标，可按店名查询。',
      query:'La Fourchette Valle Nevado Chile',refs:[meal]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "山脚 · Plaza La Góndola": ["Base area · Plaza La Góndola","山麓 · Plaza La Góndola","Base · Plaza La Góndola","عند السفح · Plaza La Góndola"],
  "在安第斯山看两端的露台": ["Two terraces in the Andes","アンデスの山麓と中腹のテラス","Dos terrazas en los Andes","شرفتان في جبال الأنديز"],
  "Valle Nevado 的山脚广场和半山餐厅由吊厢线相连。地图把这条线记作 Bajo Cero，餐厅使用的是 Bajo Zero。": ["A gondola links the base plaza at Valle Nevado to a mid-mountain restaurant. The map calls the lift Bajo Cero. The restaurant spells its name Bajo Zero.","バジェ・ネバドの山麓広場と中腹のレストランをゴンドラが結んでいます。地図上の路線名は Bajo Cero、店名は Bajo Zero です。","Un telecabina une la plaza de la base de Valle Nevado con el restaurante de media montaña. En el mapa el remonte se llama Bajo Cero y el restaurante se escribe Bajo Zero.","يربط التلفريك ساحة القاعدة في فالي نيفادو بمطعم في منتصف الجبل. على الخريطة اسم التلفريك Bajo Cero أما المطعم فاسمه Bajo Zero."],
  "订餐时核对西班牙语店名和山脚、半山的位置。计划乘缆车观光，请另查适用票种和回程时间。": ["When booking, check the Spanish name and whether the restaurant is at the base or midway up. For sightseeing, check gondola tickets and return times separately.","予約の際はスペイン語の店名と、山麓か中腹かを確認しましょう。ゴンドラで観光する場合は利用できるチケットと帰りの時刻もご確認ください。","Al reservar, confirma el nombre en español y si el local está en la base o a media montaña. Para un paseo panorámico, consulta aparte los billetes válidos y los horarios de regreso.","عند الحجز تأكد من الاسم بالإسبانية ومن موقع المطعم عند القاعدة أو منتصف الجبل. للقيام بجولة سياحية راجع تذاكر التلفريك المناسبة وأوقات العودة."],
  "半山 · 吊厢线上站附近": ["Mid-mountain · Near the upper gondola station","山の中腹 · ゴンドラ山頂駅付近","Media montaña · Cerca de la estación superior del telecabina","منتصف الجبل · قرب محطة التلفريك العليا"],
  "可以在半山露台休息，菜单有三明治、披萨和果汁。地图参照物是从基地区上来的吊厢线。": ["Stop on the terrace for sandwiches, pizza or juice. Use the gondola from the base as your map reference.","中腹のテラスでサンドイッチ、ピザ、ジュースを楽しめます。地図では山麓からのゴンドラが目印です。","Descansa en la terraza con sándwiches, pizza o zumos. En el mapa, toma como referencia el telecabina que sube desde la base.","استرح على الشرفة وتناول شطائر أو بيتزا أو عصيرًا. استخدم التلفريك الصاعد من القاعدة كمرجع على الخريطة."],
  "雪场往季餐饮介绍将这家店列在吊厢广场，供应烤物、披萨和小食。请核对本季营业情况。": ["Past resort guides list this spot in the gondola plaza for grilled dishes, pizza and snacks. Check whether it is open this season.","過去の公式案内によると、ゴンドラ広場でグリル料理、ピザ、軽食を提供する店です。今季の営業状況をご確認ください。","Guías anteriores del centro de esquí sitúan este local en la plaza del telecabina, con parrilla, pizzas y aperitivos. Confirma si abre esta temporada.","تذكر أدلة سابقة للمنتجع أن هذا المطعم في ساحة التلفريك يقدّم المشاوي والبيتزا والوجبات الخفيفة. تأكد من أنه يفتح هذا الموسم."],
  "Valle Nevado 度假区": ["Valle Nevado resort","バジェ・ネバドリゾート","Centro de esquí Valle Nevado","منتجع فالي نيفادو"],
  "法式餐厅。雪场网页提供餐饮介绍，当前未核实店铺坐标，可按店名查询。": ["French cuisine. The resort website describes the restaurant. Its coordinates are unverified, so search by name.","フランス料理店。公式サイトで紹介されています。店舗の座標は未確認のため、店名で検索してください。","Restaurante francés con información en la web del centro de esquí. Sus coordenadas aún no están verificadas. Búscalo por su nombre.","مطعم فرنسي يعرّف به موقع المنتجع. لم تُؤكّد إحداثياته بعد، لذا ابحث عنه بالاسم."],
  "Valle Nevado · 山地餐厅": ["Valle Nevado · Mountain restaurants","バジェ・ネバド · 山のレストラン","Valle Nevado · Restaurantes de montaña","فالي نيفادو · مطاعم الجبل"],
  "Valle Nevado · 缆车与票务": ["Valle Nevado · Gondola and tickets","バジェ・ネバド · ゴンドラとチケット","Valle Nevado · Telecabina y billetes","فالي نيفادو · التلفريك والتذاكر"],
}
