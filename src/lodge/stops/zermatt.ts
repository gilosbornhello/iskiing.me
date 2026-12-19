import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const peak: Citation = ['采尔马特缆车 · 冰川天堂','https://www.matterhornparadise.ch/en/experience/peaks/matterhorn-glacier-paradise']
const food: Citation = ['采尔马特缆车 · 山顶餐厅','https://www.matterhornparadise.ch/en/experience/culinary-delights/restaurant-matterhorn-glacier-paradise']
const sun: Citation = ['采尔马特旅游局 · Sunnegga','https://zermatt.swiss/en/p/buffet-bar-sunnegga-01tVj000005DoQjIAK']

export default {
  headline:'小马特洪峰看冰川，苏内加约午餐',
  lead:'冰川天堂的餐厅、观景台和冰宫集中在小马特洪峰站区。想和没有带雪具的同伴会合，也可以了解另一侧 Sunnegga 车站旁的餐厅。',
  tips:'站区标记取自索道轨迹。图上海拔对应模型中的站点，观景台和室内餐厅的高度会有差异。跨境滑行需另查雪票及两侧运营信息。',
  refs:[peak,sun],
  items:[
    {id:'paradise',title:'冰川天堂观景台',kind:'spot',location:'Klein Matterhorn · 山顶站区',
      note:'小马特洪峰的观景台和冰宫同属冰川天堂景区。先确认当天缆车与观光设施的开放安排。',
      query:'Matterhorn Glacier Paradise viewing platform Zermatt',terminal:['L1',1,'Trockener Steg - Klein Matterhorn Glacier Ride'],refs:[peak]},
    {id:'glacier',title:'冰川天堂餐厅',kind:'food',location:'Matterhorn Glacier Paradise',
      note:'山顶餐厅提供瓦莱州地方餐食，也可以点饮料和小吃。地图参照点与观景台共用。',
      query:'Restaurant Matterhorn Glacier Paradise Zermatt',terminal:['L1',1,'Trockener Steg - Klein Matterhorn Glacier Ride'],refs:[food,peak]},
    {id:'sunnegga',title:'Buffet Bar Sunnegga',kind:'food',location:'苏内加地面缆车上站旁',
      note:'从 Sunnegga 车站可以步行到店，适合与乘地面缆车上山的同伴碰面。',
      query:'Buffet Bar Sunnegga Zermatt',terminal:['L25',1,'Zermatt–Sunnegga funicular'],refs:[sun]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "小马特洪峰看冰川，苏内加约午餐": ["Glacier views on Klein Matterhorn, lunch at Sunnegga","クライン・マッターホルンで氷河を眺め、スネガでランチ","Glaciares en Klein Matterhorn y almuerzo en Sunnegga","إطلالة على النهر الجليدي من كلاين ماترهورن وغداء في سونيغا"],
  "冰川天堂的餐厅、观景台和冰宫集中在小马特洪峰站区。想和没有带雪具的同伴会合，也可以了解另一侧 Sunnegga 车站旁的餐厅。": ["Glacier Paradise’s restaurant, viewing platform and Glacier Palace are clustered around Klein Matterhorn station. Meeting someone without ski gear? Try the restaurant by Sunnegga station on the other side.","グレッシャー・パラダイスのレストラン、展望台、グレッシャー・パレスはクライン・マッターホルン駅周辺に集まっています。スキー用具を持たない仲間との待ち合わせなら、反対側のスネガ駅近くの店も便利です。","El restaurante, el mirador y el Palacio de Hielo de Glacier Paradise están junto a la estación de Klein Matterhorn. Para quedar con alguien sin equipo de esquí, mira también el restaurante de la estación de Sunnegga, al otro lado.","يقع مطعم غليشر بارادايس ومنصة المشاهدة وقصر الجليد قرب محطة كلاين ماترهورن. للقاء أصدقاء بلا معدات تزلج يمكنك أيضًا اختيار المطعم المجاور لمحطة سونيغا على الجانب الآخر."],
  "站区标记取自索道轨迹。图上海拔对应模型中的站点，观景台和室内餐厅的高度会有差异。跨境滑行需另查雪票及两侧运营信息。": ["Pins follow the lift tracks. Elevations refer to the modelled stations and may differ from those of the platform and indoor restaurant. For cross-border skiing, check pass coverage and operations on both sides.","ピンはリフトの軌跡から取得しています。地図上の標高は模型の駅の位置で、展望台や屋内レストランとは異なる場合があります。国境を越えて滑る場合は、チケットの対象範囲と両側の運行情報をご確認ください。","Los marcadores se basan en los trazados de los remontes. Las altitudes de las estaciones del modelo pueden diferir de las del mirador y el restaurante. Para cruzar la frontera esquiando, consulta la cobertura del forfait y la apertura en ambos lados.","تستند العلامات إلى مسارات المصاعد. تمثل الارتفاعات محطات النموذج وقد تختلف عن ارتفاع منصة المشاهدة والمطعم الداخلي. للتزلج عبر الحدود تحقّق من نطاق التذكرة وحالة التشغيل على الجانبين."],
  "冰川天堂观景台": ["Glacier Paradise viewing platform","グレッシャー・パラダイス展望台","Mirador de Glacier Paradise","منصة مشاهدة غليشر بارادايس"],
  "Klein Matterhorn · 山顶站区": ["Klein Matterhorn · Summit station area","クライン・マッターホルン · 山頂駅付近","Klein Matterhorn · Zona de la estación superior","كلاين ماترهورن · محيط محطة القمة"],
  "小马特洪峰的观景台和冰宫同属冰川天堂景区。先确认当天缆车与观光设施的开放安排。": ["The Klein Matterhorn viewing platform and Glacier Palace are both part of Glacier Paradise. Check today’s cable car and attraction opening times before visiting.","クライン・マッターホルンの展望台とグレッシャー・パレスは、どちらもグレッシャー・パラダイスの施設。訪れる前にロープウェイと各施設の当日の営業時間をご確認ください。","El mirador de Klein Matterhorn y el Palacio de Hielo forman parte de Glacier Paradise. Comprueba los horarios del teleférico y de las atracciones para ese día.","منصة مشاهدة كلاين ماترهورن وقصر الجليد من معالم غليشر بارادايس. تحقّق أولًا من مواعيد التلفريك والمرافق السياحية لهذا اليوم."],
  "冰川天堂餐厅": ["Glacier Paradise restaurant","グレッシャー・パラダイス・レストラン","Restaurante de Glacier Paradise","مطعم غليشر بارادايس"],
  "山顶餐厅提供瓦莱州地方餐食，也可以点饮料和小吃。地图参照点与观景台共用。": ["The summit restaurant serves regional dishes from Valais, drinks and snacks. It shares a map pin with the viewing platform.","山頂のレストランではヴァレー州の郷土料理やドリンク、軽食が楽しめます。地図のピンは展望台と共通です。","El restaurante de la cima sirve platos típicos del Valais, bebidas y aperitivos. Comparte marcador con el mirador.","يقدم مطعم القمة أطباقًا محلية من فاليه ومشروبات ووجبات خفيفة. ويشترك مع منصة المشاهدة في العلامة على الخريطة."],
  "苏内加地面缆车上站旁": ["Beside Sunnegga’s upper funicular station","スネガのケーブルカー山頂駅の隣","Junto a la estación superior del funicular de Sunnegga","بجوار المحطة العليا لقطار سونيغا الجبلي"],
  "从 Sunnegga 车站可以步行到店，适合与乘地面缆车上山的同伴碰面。": ["A short walk from Sunnegga station, this is a convenient spot to meet friends coming up by funicular.","スネガ駅から徒歩で行けるので、ケーブルカーで上がってくる仲間との待ち合わせに便利です。","Se llega a pie desde la estación de Sunnegga. Es un buen lugar para quedar con quienes suben en funicular.","يمكن الوصول إليه سيرًا من محطة سونيغا، وهو مناسب للقاء الأصدقاء القادمين بالقطار الجبلي."],
  "采尔马特缆车 · 冰川天堂": ["Zermatt Bergbahnen · Glacier Paradise","ツェルマット登山鉄道 · グレッシャー・パラダイス","Zermatt Bergbahnen · Glacier Paradise","مصاعد زيرمات · غليشر بارادايس"],
  "采尔马特旅游局 · Sunnegga": ["Zermatt Tourism · Sunnegga","ツェルマット観光局 · スネガ","Turismo de Zermatt · Sunnegga","هيئة سياحة زيرمات · سونيغا"],
  "采尔马特缆车 · 山顶餐厅": ["Zermatt Bergbahnen · Summit restaurant","ツェルマット登山鉄道 · 山頂レストラン","Zermatt Bergbahnen · Restaurante de la cima","مصاعد زيرمات · مطعم القمة"],
}
