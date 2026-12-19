import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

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

export const translations: Lexicon = {
  "McDougall’s Chondola 上站": ["McDougall’s Chondola upper station","McDougall’s Chondola 山頂駅","Estación superior de McDougall’s Chondola","محطة McDougall’s Chondola العليا"],
  "山顶热巧克力，山脚咖啡": ["Hot chocolate up top, coffee at the base","山頂のホットチョコと山麓のコーヒー","Chocolate en la cima, café en la base","شوكولاتة ساخنة في القمة وقهوة عند السفح"],
  "沿 McDougall’s 线路可以找到山顶的 Vista Bar。想在基地区等人，可按庭院附近 The Lounge 的店名搜索。Captain’s Basin 在另一片雪道。": ["Follow McDougall’s up to Vista Bar. At the base, search for The Lounge by the courtyard to meet friends. Captain’s Basin is in a separate ski area.","McDougall’sをたどると山頂のVista Barへ。山麓で待ち合わせるなら中庭近くのThe Loungeを検索。Captain’s Basinは別のゲレンデです。","Sigue McDougall’s hasta Vista Bar en la cima. Para quedar en la base busca The Lounge, junto al patio. Captain’s Basin está en otro sector.","اتبع خط McDougall’s إلى Vista Bar في الأعلى. للقاء عند السفح ابحث عن The Lounge بجانب الساحة. تقع Captain’s Basin في منطقة تزلج أخرى."],
  "雪场餐饮目录也收录 Treble Cone，查看菜单和营业安排时先确认选择的是 Cardrona。": ["The dining directory also covers Treble Cone. Select Cardrona before checking menus and opening times.","飲食ガイドにはTreble Coneも掲載されています。メニューや営業時間はCardronaを選択して確認しましょう。","El directorio también incluye Treble Cone. Selecciona Cardrona antes de consultar menús y horarios.","يشمل دليل المطاعم أيضًا Treble Cone. اختر Cardrona قبل مراجعة القوائم والمواعيد."],
  "这处山景休息点有热巧克力和奶酪拼盘。上山前可先确认天气和当天开放情况。": ["Enjoy mountain views, hot chocolate and cheese platters here. Check the weather and today’s opening hours before going up.","山を眺めながらホットチョコやチーズの盛り合わせを楽しめます。登る前に天気と当日の営業状況をご確認ください。","Disfruta de las vistas, el chocolate caliente y las tablas de quesos. Consulta el tiempo y los horarios antes de subir.","استمتع بإطلالة الجبل والشوكولاتة الساخنة وأطباق الجبن. راجع الطقس ومواعيد اليوم قبل الصعود."],
  "Captain’s Basin 雪道区": ["Captain’s Basin ski area","Captain’s Basin ゲレンデ","Sector Captain’s Basin","منطقة تزلج Captain’s Basin"],
  "位于 Captain’s Basin 的披萨店。图钉用 Captain’s Express 下站作片区参照，具体入口请按雪场指引辨认。": ["This pizzeria is in Captain’s Basin. The pin marks the base of Captain’s Express for reference. Follow resort signs to the entrance.","Captain’s Basinにあるピザ店です。ピンは目印となるCaptain’s Express山麓駅。入口は現地の案内でご確認ください。","La pizzería está en Captain’s Basin. El marcador señala la base de Captain’s Express como referencia. Sigue las indicaciones hasta la entrada.","يقع مطعم البيتزا في Captain’s Basin. تحدد العلامة قاعدة Captain’s Express للاستدلال. اتبع لافتات المنتجع إلى المدخل."],
  "基地区 · 庭院对面": ["Base area · Across from the courtyard","山麓 · 中庭の向かい","Base · Frente al patio","السفح · مقابل الساحة"],
  "官方餐饮目录列有现制咖啡、热汤和甜咸点心。可以用英文原名和度假区名称一起搜索。": ["The official guide lists fresh coffee, hot soup and sweet and savoury snacks. Search using the English name together with the resort name.","公式ガイドには淹れたてのコーヒー、温かいスープ、甘いものや塩味の軽食が載っています。英語の店名とリゾート名で検索できます。","La guía oficial incluye café recién hecho, sopas calientes y aperitivos dulces y salados. Busca el nombre en inglés junto con el de la estación.","يذكر الدليل الرسمي القهوة الطازجة والحساء الساخن والوجبات الحلوة والمالحة. ابحث بالاسم الإنجليزي مع اسم المنتجع."],
  "Cardrona · 场区介绍": ["Cardrona · Resort guide","Cardrona · エリア案内","Cardrona · Guía de la estación","Cardrona · دليل المنتجع"],
  "Cardrona · 餐饮与咖啡": ["Cardrona · Dining and cafés","Cardrona · 食事とカフェ","Cardrona · Restaurantes y cafeterías","Cardrona · المطاعم والمقاهي"],
  "Cardrona · 开放安排": ["Cardrona · Opening hours","Cardrona · 営業時間","Cardrona · Horarios","Cardrona · أوقات العمل"],
}
