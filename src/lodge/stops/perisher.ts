import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const guide: Citation = ['Perisher · 餐厅与咖啡馆','https://www.perisher.com.au/resort-info/know-perisher/restaurants-and-cafe-guide']
const cafe: Citation = ['Perisher · Mid-Station','https://www.perisher.com.au/resort-info/know-perisher/restaurants-and-cafe-guide/mid-station-cafe-restaurant']

export default {
  headline:'在不同山脚找补给',
  lead:'Front Valley、Mt Perisher、Guthega 和 Blue Cow 是不同的片区。若同伴只记得餐厅名称，先看下方英文位置，再约具体的站点。',
  tips:'部分窗口只在特定时段营业。Blue Cow Terminal 上下层有不同餐饮点，集合时还要确认楼层。',
  refs:[guide],
  items:[
    {id:'mid',title:'Mid-Station Café',kind:'cafe',location:'Perisher Quad Express 中站',
      note:'中途休息时可以点咖啡、华夫饼和甜甜圈。轨迹只有上下站，暂不把中站推算为线路中点。',
      query:'Mid-Station Café Restaurant Perisher Quad Express',refs:[cafe,guide]},
    {id:'eyre',title:'Eyre Kiosk',kind:'food',location:'Mt Perisher · Eyre T-Bar 下站',
      note:'Eyre 拖牵下站附近的餐饮窗口，营业时段请查看雪场餐饮指南。',
      query:'Eyre Kiosk Mt Perisher',terminal:['L7',0,'Eyre T-Bar'],refs:[guide]},
    {id:'burning',title:'Burning Log Restaurant',kind:'food',location:'Guthega · Blue Calf T-Bar 下站',
      note:'这家店在 Guthega 片区的 Blue Calf 拖牵附近。名称相似的 Blue Cow 是另一个区域。',
      query:'Burning Log Restaurant Guthega Perisher',terminal:['L21',0,'Blue Calf T-Bar'],refs:[guide]},
    {id:'bluecow',title:'Blue Cow Bistro',kind:'food',location:'Blue Cow Terminal 上层',
      note:'在 Blue Cow 站楼上层寻找餐厅，下层另有 Subarista Café。搜索时可使用站楼名称。',
      query:'Blue Cow Bistro Blue Cow Terminal Perisher',refs:[guide]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "Mt Perisher · Eyre T-Bar 下站": ["Mt Perisher · Base of Eyre T-Bar","Mt Perisher · Eyre T-Bar 山麓駅","Mt Perisher · Base de Eyre T-Bar","Mt Perisher · محطة Eyre T-Bar السفلى"],
  "Guthega · Blue Calf T-Bar 下站": ["Guthega · Base of Blue Calf T-Bar","Guthega · Blue Calf T-Bar 山麓駅","Guthega · Base de Blue Calf T-Bar","Guthega · محطة Blue Calf T-Bar السفلى"],
  "在不同山脚找补给": ["Where to refuel around the mountain","各エリアの麓でひと休み","Dónde reponer fuerzas en cada sector","أين تتناول الطعام عند سفح الجبل"],
  "Front Valley、Mt Perisher、Guthega 和 Blue Cow 是不同的片区。若同伴只记得餐厅名称，先看下方英文位置，再约具体的站点。": ["Front Valley, Mt Perisher, Guthega and Blue Cow are separate areas. If your friends only remember a restaurant name, check its English location below before agreeing on a station.","Front Valley、Mt Perisher、Guthega、Blue Cow は別々のエリアです。店名しかわからない場合は、下の英語の地名を確認してから集合する駅を決めましょう。","Front Valley, Mt Perisher, Guthega y Blue Cow son sectores distintos. Si tu grupo solo recuerda el nombre del restaurante, comprueba abajo la ubicación en inglés antes de elegir una estación para quedar.","مناطق Front Valley وMt Perisher وGuthega وBlue Cow منفصلة. إذا لم يتذكر أصدقاؤك سوى اسم المطعم، فتحقّق أدناه من اسم الموقع بالإنجليزية قبل الاتفاق على محطة للقاء."],
  "部分窗口只在特定时段营业。Blue Cow Terminal 上下层有不同餐饮点，集合时还要确认楼层。": ["Some counters open only at certain hours. Blue Cow Terminal has different dining spots on each level, so agree on the floor too.","時間帯によっては休業する売店もあります。Blue Cow Terminal は上下階で店が異なるので、集合する階も決めましょう。","Algunos puestos tienen horario limitado. En Blue Cow Terminal hay locales distintos en cada planta. Concreta también la planta.","تفتح بعض الأكشاك لساعات محددة. في مبنى Blue Cow Terminal أماكن مختلفة لتناول الطعام بكل طابق، فاتفقوا على الطابق أيضًا."],
  "Perisher Quad Express 中站": ["Perisher Quad Express · Mid-station","Perisher Quad Express 中間駅","Perisher Quad Express · Estación intermedia","محطة Perisher Quad Express الوسطى"],
  "中途休息时可以点咖啡、华夫饼和甜甜圈。轨迹只有上下站，暂不把中站推算为线路中点。": ["Stop for coffee, waffles and doughnuts. The track only records the two ends, so the mid-station is left unmarked.","コーヒー、ワッフル、ドーナツで休憩を。記録された軌跡には両端の駅しかないため、中間駅の位置は推測せずに表示を省いています。","Haz una pausa para tomar café, gofres y rosquillas. El trazado solo registra los dos extremos, así que la estación intermedia queda sin marcar.","استرح مع القهوة والوافل والدونات. لا يسجّل المسار سوى محطتَي البداية والنهاية، لذلك لم نضع علامة تقديرية للمحطة الوسطى."],
  "Eyre 拖牵下站附近的餐饮窗口，营业时段请查看雪场餐饮指南。": ["A food counter near the bottom of the Eyre surface lift. Check the resort dining guide for hours.","Eyre 牽引リフトの山麓駅近くの売店。営業時間はスキー場の飲食ガイドをご確認ください。","Un puesto de comida junto a la base del telesquí Eyre. Consulta el horario en la guía de restaurantes de la estación.","كشك طعام قرب أسفل مصعد السحب Eyre. راجع دليل مطاعم المنتجع لمعرفة ساعات العمل."],
  "这家店在 Guthega 片区的 Blue Calf 拖牵附近。名称相似的 Blue Cow 是另一个区域。": ["Look near the Blue Calf surface lift in Guthega. The similarly named Blue Cow is a separate area.","Guthega にある Blue Calf 牽引リフトの近くです。名前の似た Blue Cow は別のエリアです。","Busca junto al telesquí Blue Calf, en Guthega. Blue Cow tiene un nombre parecido, pero es otro sector.","يقع قرب مصعد السحب Blue Calf في Guthega. أما Blue Cow فهي منطقة أخرى رغم تشابه الاسمين."],
  "Blue Cow Terminal 上层": ["Blue Cow Terminal · Upper level","Blue Cow Terminal 上階","Blue Cow Terminal · Planta superior","مبنى Blue Cow Terminal · الطابق العلوي"],
  "在 Blue Cow 站楼上层寻找餐厅，下层另有 Subarista Café。搜索时可使用站楼名称。": ["The restaurant is upstairs at Blue Cow Terminal. Subarista Café is downstairs. Try searching by the terminal name.","Blue Cow Terminal 上階のレストラン。下階には Subarista Café もあります。建物名で検索できます。","El restaurante está en la planta superior de Blue Cow Terminal. Abajo está Subarista Café. Prueba a buscar por el nombre de la terminal.","يقع المطعم في الطابق العلوي من Blue Cow Terminal ومقهى Subarista في الطابق السفلي. يمكنك البحث باسم المبنى."],
  "Perisher · 餐厅与咖啡馆": ["Perisher · Restaurants and cafés","ペリッシャー · レストランとカフェ","Perisher · Restaurantes y cafeterías","بيريشر · المطاعم والمقاهي"],
}
