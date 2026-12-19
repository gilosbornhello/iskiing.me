import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const restaurants: Citation = ['Åre Sweden · 山间餐厅地图册','https://aresweden.com/en/eat-and-drink/eat-out/']
const tourism: Citation = ['SkiStar · 奥勒餐饮','https://www.skistar.com/en/ski-destinations/are/winter-in-are/mat-och-noje/']

export default {
  headline:'在奥勒找一处雪道旁的暖屋',
  lead:'想在山间喝咖啡，可以先找 Hummelliften 上站。也可以从镇上沿 Bergbanan 地面缆车，在 Fjällgården 一带会合。',
  tips:'地名里的 Å 和 ä 可以输入普通的 a 来搜索。山上餐厅的营业时段可能随索道调整。',
  refs:[restaurants,tourism],
  items:[
    {id:'hummel',title:'Hummelstugan',kind:'food',location:'Hummelliften 上站',
      note:'山间小屋供应柴火披萨、家常菜和咖啡点心。乘 Hummelliften 时可留意上站附近的店招。',
      query:'Hummelstugan Åre',terminal:['L29',1,'Å32 - Hummelliften'],refs:[restaurants]},
    {id:'basecamp',title:'BaseCamp Åreskutan',kind:'cafe',location:'Kabinbanan 山顶站内',
      note:'想短暂停靠，可以在山顶站楼里找这处简餐与饮品服务点。山顶站与实际山峰是两个位置。',
      query:'BaseCamp Åreskutan Åre',terminal:['L1',1,'Å29 - Kabinbanan'],refs:[restaurants]},
    {id:'fjallgarden',title:'Fjällgården',kind:'hotel',location:'Bergbanan 上站片区',
      note:'酒店和餐厅在地面缆车上站、Fjällgårdsexpressen 下站附近。图钉标在后者的下站。',
      query:'Hotell Fjällgården Åre',terminal:['L16',0,'Å34 - Fjällgårdsexpressen'],refs:[restaurants]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "Hummelliften 上站": ["Hummelliften upper station","Hummelliften 山頂駅","Estación superior de Hummelliften","محطة Hummelliften العليا"],
  "在奥勒找一处雪道旁的暖屋": ["Warm up by the pistes in Åre","オーレのゲレンデ脇でひと休み","Un refugio junto a las pistas de Åre","استراحة دافئة بجوار مسارات أوره"],
  "想在山间喝咖啡，可以先找 Hummelliften 上站。也可以从镇上沿 Bergbanan 地面缆车，在 Fjällgården 一带会合。": ["For coffee on the mountain, start at the top of Hummelliften. You can also take the Bergbanan funicular from town to meet near Fjällgården.","山でコーヒーを飲むならHummelliftenの山頂駅へ。街からBergbananのケーブルカーに乗り、Fjällgården周辺で待ち合わせるのもおすすめです。","Para tomar café en la montaña, busca la llegada de Hummelliften. También puedes subir desde el pueblo en el funicular Bergbanan y quedar cerca de Fjällgården.","للقهوة على الجبل ابدأ من أعلى Hummelliften. ويمكنك أيضًا ركوب قطار Bergbanan الجبلي من البلدة للقاء قرب Fjällgården."],
  "地名里的 Å 和 ä 可以输入普通的 a 来搜索。山上餐厅的营业时段可能随索道调整。": ["Type a plain a to find names with Å or ä. Mountain restaurants may change their hours with the lift schedule.","Åやäはaでも検索できます。山のレストランはリフトの運行に合わせて営業時間が変わる場合があります。","Puedes escribir a en lugar de Å o ä. Los horarios de los restaurantes de montaña pueden cambiar con los remontes.","يمكن كتابة a بدلًا من Å أو ä عند البحث. قد تتغيّر ساعات عمل المطاعم الجبلية تبعًا لمواعيد المصاعد."],
  "山间小屋供应柴火披萨、家常菜和咖啡点心。乘 Hummelliften 时可留意上站附近的店招。": ["This lodge serves wood-fired pizza, home cooking, coffee and pastries. Look for its sign near the top of Hummelliften.","薪窯ピザや家庭料理、コーヒーとお菓子が楽しめる山小屋。Hummelliften山頂駅付近の看板が目印です。","Este refugio sirve pizza al horno de leña, comida casera, café y dulces. Busca el letrero al llegar arriba en Hummelliften.","يقدّم الكوخ بيتزا على الحطب وأطباقًا منزلية وقهوة وحلويات. ابحث عن لافتته قرب أعلى Hummelliften."],
  "Kabinbanan 山顶站内": ["Inside the Kabinbanan top station","Kabinbanan 山頂駅構内","Dentro de la estación superior de Kabinbanan","داخل محطة Kabinbanan العليا"],
  "想短暂停靠，可以在山顶站楼里找这处简餐与饮品服务点。山顶站与实际山峰是两个位置。": ["Stop in the top station for a snack or drink. The station and the summit are in different places.","山頂駅舎の軽食・ドリンク売り場でひと休み。駅舎と実際の山頂は別の場所にあります。","En la estación superior puedes tomar algo rápido. La estación y la cima están en puntos distintos.","توقّف لوجبة خفيفة أو مشروب في مبنى المحطة العليا. يختلف موقعها عن قمة الجبل."],
  "Bergbanan 上站片区": ["Near the top of Bergbanan","Bergbanan 山頂駅周辺","Zona superior de Bergbanan","قرب أعلى Bergbanan"],
  "酒店和餐厅在地面缆车上站、Fjällgårdsexpressen 下站附近。图钉标在后者的下站。": ["The hotel and restaurant are near the top of the funicular and the base of Fjällgårdsexpressen. The pin marks the latter.","ホテルとレストランはケーブルカー山頂駅とFjällgårdsexpressen山麓駅の近くです。ピンは後者を示します。","El hotel y el restaurante están cerca de la llegada del funicular y la base de Fjällgårdsexpressen. El marcador señala esta última.","يقع الفندق والمطعم قرب أعلى القطار الجبلي وقاعدة Fjällgårdsexpressen. تشير العلامة إلى القاعدة."],
  "Åre Sweden · 山间餐厅地图册": ["Åre Sweden · Mountain dining map","Åre Sweden · 山のレストランマップ","Åre Sweden · Mapa de restaurantes de montaña","Åre Sweden · خريطة مطاعم الجبل"],
  "SkiStar · 奥勒餐饮": ["SkiStar · Dining in Åre","SkiStar · オーレの食事","SkiStar · Comer en Åre","SkiStar · مطاعم أوره"],
}
