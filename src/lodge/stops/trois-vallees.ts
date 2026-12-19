import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const meribel: Citation = ['梅里贝尔旅游局 · Saulire 中站','https://www.meribel.net/apidae/la-folie-douce-meribel-courchevel/']
const roof: Citation = ['瓦勒托伦斯旅游局 · Caron 3200','https://www.valthorens.com/en/equipement/caron-3200/']
const meal: Citation = ['瓦勒托伦斯旅游局 · 山顶餐厅','https://www.valthorens.com/en/restaurant/restaurant-caron-3200/']

export default {
  headline:'先选山谷，再选午餐地点',
  lead:'在梅里贝尔一侧，搜 Saulire 1 可找到中间站的餐厅。想看更高处的山景，则在瓦勒托伦斯一侧找 Cime Caron。',
  tips:'跨谷换乘可能需要多条上山线。请提前记下回程索道和当天末班时间，再决定去哪个山头。',
  refs:[meribel,roof],
  items:[
    {id:'folie',title:'La Folie Douce',kind:'spot',location:'Méribel · Saulire 中站',
      note:'这里集中了餐饮和演出空间。与同伴约在 Saulire 中站时，可以用这处场所作参照。',
      query:'La Folie Douce Méribel Courchevel',terminal:['L32',1,'Saulire 1'],refs:[meribel]},
    {id:'fruitiere',title:'La Fruitière',kind:'food',location:'La Folie Douce 餐厅区',
      note:'这家餐厅主打当地食材，同一区域还有意大利餐厅 Cucuccina。订位时说明是 Méribel 一侧。',
      query:'La Fruitière La Folie Douce Méribel',terminal:['L32',1,'Saulire 1'],refs:[meribel]},
    {id:'caron',title:'Caron 3200',kind:'food',location:'Val Thorens · Cime Caron 上站',
      note:'山顶建筑内有餐厅、简餐和展映空间，屋顶另有观景区。请单独核对登顶缆车和各项设施开放情况。',
      query:'Caron 3200 Cime Caron Val Thorens',terminal:['L18',1,'Cime Caron'],refs:[roof,meal]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "Val Thorens · Cime Caron 上站": ["Val Thorens · Cime Caron upper station","ヴァル・トランス · Cime Caron 山頂駅","Val Thorens · Estación superior de Cime Caron","فال تورانس · محطة Cime Caron العليا"],
  "先选山谷，再选午餐地点": ["Pick a valley, then a lunch spot","谷を決めてからランチ選び","Elige primero el valle y luego dónde comer","اختر الوادي أولًا ثم مكان الغداء"],
  "在梅里贝尔一侧，搜 Saulire 1 可找到中间站的餐厅。想看更高处的山景，则在瓦勒托伦斯一侧找 Cime Caron。": ["On the Méribel side, search for Saulire 1 to find the restaurants at the mid-station. For higher mountain views, look for Cime Caron on the Val Thorens side.","メリベル側なら Saulire 1 を検索して中間駅のレストランへ。もっと高い場所から山を望むなら、ヴァル・トランス側の Cime Caron を探しましょう。","En Méribel, busca Saulire 1 para encontrar los restaurantes de la estación intermedia. Para disfrutar de vistas desde más arriba, busca Cime Caron en Val Thorens.","في جهة ميريبيل ابحث عن Saulire 1 للعثور على مطاعم المحطة الوسطى. ولإطلالة من ارتفاع أكبر، ابحث عن Cime Caron في جهة فال تورانس."],
  "跨谷换乘可能需要多条上山线。请提前记下回程索道和当天末班时间，再决定去哪个山头。": ["Crossing valleys may take several lifts. Note your return lifts and the day’s closing times before deciding which peak to visit.","谷を越えるには複数のリフトを乗り継ぐ場合があります。帰りのリフトと当日の最終時刻を確認してから行き先を決めましょう。","Cruzar de un valle a otro puede requerir varios remontes. Apunta los de regreso y sus horarios de cierre del día antes de decidir a qué cima ir.","قد يتطلب الانتقال بين الوديان عدة مصاعد. دوّن مصاعد العودة ومواعيد آخر رحلات اليوم قبل اختيار القمة."],
  "Méribel · Saulire 中站": ["Méribel · Saulire mid-station","メリベル · Saulire 中間駅","Méribel · Estación intermedia de Saulire","ميريبيل · محطة Saulire الوسطى"],
  "这里集中了餐饮和演出空间。与同伴约在 Saulire 中站时，可以用这处场所作参照。": ["This dining and performance venue makes a useful landmark when meeting friends at the Saulire mid-station.","レストランとショーの会場が集まる場所。Saulire 中間駅で待ち合わせる際の目印になります。","Este espacio de restauración y espectáculos sirve de referencia para quedar en la estación intermedia de Saulire.","يجمع هذا المكان بين المطاعم والعروض، ويسهل الاستدلال به للقاء الأصدقاء في محطة Saulire الوسطى."],
  "La Folie Douce 餐厅区": ["La Folie Douce dining area","La Folie Douce レストラン街","Zona de restaurantes de La Folie Douce","منطقة مطاعم La Folie Douce"],
  "这家餐厅主打当地食材，同一区域还有意大利餐厅 Cucuccina。订位时说明是 Méribel 一侧。": ["The restaurant focuses on local ingredients. Italian restaurant Cucuccina is nearby. Specify the Méribel side when booking.","地元食材を生かしたレストラン。同じエリアにはイタリア料理の Cucuccina も。予約時はメリベル側と伝えましょう。","El restaurante destaca por sus ingredientes locales. En la misma zona está el italiano Cucuccina. Al reservar, especifica que es en Méribel.","يركز المطعم على المكونات المحلية. ويقع مطعم Cucuccina الإيطالي في المنطقة نفسها. حدّد جهة ميريبيل عند الحجز."],
  "山顶建筑内有餐厅、简餐和展映空间，屋顶另有观景区。请单独核对登顶缆车和各项设施开放情况。": ["The summit building has a restaurant, casual dining, a screening room and a rooftop viewpoint. Check the summit cable car and each facility’s hours separately.","山頂の建物にはレストラン、軽食、上映スペース、屋上の展望エリアがあります。山頂へのロープウェイと各施設の営業状況を個別にご確認ください。","El edificio de la cima tiene restaurante, comida rápida, sala de proyección y mirador en la azotea. Consulta por separado los horarios del teleférico y de cada instalación.","يضم مبنى القمة مطعمًا ووجبات خفيفة وقاعة عرض ومطلًا على السطح. تحقّق من مواعيد تلفريك القمة وكل مرفق على حدة."],
  "梅里贝尔旅游局 · Saulire 中站": ["Méribel Tourism · Saulire mid-station","メリベル観光局 · Saulire 中間駅","Turismo de Méribel · Estación intermedia de Saulire","هيئة سياحة ميريبيل · محطة Saulire الوسطى"],
  "瓦勒托伦斯旅游局 · Caron 3200": ["Val Thorens Tourism · Caron 3200","ヴァル・トランス観光局 · Caron 3200","Turismo de Val Thorens · Caron 3200","هيئة سياحة فال تورانس · Caron 3200"],
  "瓦勒托伦斯旅游局 · 山顶餐厅": ["Val Thorens Tourism · Summit restaurant","ヴァル・トランス観光局 · 山頂レストラン","Turismo de Val Thorens · Restaurante de la cima","هيئة سياحة فال تورانس · مطعم القمة"],
}
