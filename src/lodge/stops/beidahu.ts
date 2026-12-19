import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const official: Citation = ['北大湖 · 度假区商业与酒店','https://www.beidahu.com/business.html']
const meal: Citation = ['北大湖 · 地中海餐厅','https://www.beidahu.com/hotel_1/6.html']
const local: Citation = ['66 滑雪 · 山脚片区实地攻略','https://66ski.com/pages/guides/beidahuguide.html']

export default {
  headline:'从奥体中心找山脚补给',
  lead:'先在地图上辨认 C、E、G 索道下站。想和同伴吃饭，可以约在这片基地区。住在 H 索或 J 索附近，出门时再确认各自酒店的滑雪入口。',
  tips:'餐饮和住宿地点采用度假区目录，站区关系参考往季实地攻略。酒店餐厅可能对住客和访客提供不同服务。',
  refs:[official,local],
  items:[
    {id:'olympic',title:'奥体中心',kind:'service',location:'山脚服务区 · C、E、G 索一带',
      note:'可在基地区寻找休息和餐饮服务。图钉取自 C 索下站，用来辨认这片区域。',
      query:'吉林北大湖滑雪度假区 奥体中心',terminal:['L12',0,'C'],refs:[local,official]},
    {id:'commune',title:'COMMUNE 幻师',kind:'food',location:'奥体中心片区',
      note:'度假区收录的自选餐酒吧，适合结束滑行后聚餐。店铺位置参考往季攻略，请核对当前楼层。',
      query:'北大湖滑雪度假区 COMMUNE 幻师',terminal:['L12',0,'C'],refs:[official,local]},
    {id:'time',title:'北美时光度假酒店',kind:'hotel',location:'H 索下站片区',
      note:'从山脚看 H 索，可找到酒店所在片区。把酒店入口与雪道入口分开核对，尤其是携带大件行李时。',
      query:'吉林北大湖 北美时光度假酒店',terminal:['L11',0,'H'],refs:[official,local]},
    {id:'med',title:'地中海餐厅',kind:'food',location:'Club Med 北大湖度假村',
      note:'北大湖度假区将该餐厅列在 Club Med 名下。到访前请确认预订方式与住客用餐权益。',
      query:'吉林北大湖 Club Med 地中海餐厅',refs:[meal]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "从奥体中心找山脚补给": ["Base-area services around the Olympic Center","山麓のサービスはオリンピックセンターから","Servicios en la base del Centro Olímpico","خدمات السفح حول المركز الأولمبي"],
  "先在地图上辨认 C、E、G 索道下站。想和同伴吃饭，可以约在这片基地区。住在 H 索或 J 索附近，出门时再确认各自酒店的滑雪入口。": ["Find the bases of lifts C, E and G on the map. This is a useful place to meet for food. If you’re staying near lifts H or J, check where to access the slopes from your hotel.","地図でC・E・Gリフトの山麓駅を探しましょう。食事の待ち合わせに便利な一帯です。H・Jリフト付近に宿泊するならホテルからのゲレンデ入口も確認しましょう。","Localiza las bases de los remontes C, E y G para quedar a comer. Si te alojas cerca de H o J, comprueba el acceso a las pistas desde tu hotel.","حدّد قواعد المصاعد C وE وG على الخريطة للقاء الأصدقاء لتناول الطعام. إذا كنت تقيم قرب H أو J فتحقق من مدخل المسارات من فندقك."],
  "餐饮和住宿地点采用度假区目录，站区关系参考往季实地攻略。酒店餐厅可能对住客和访客提供不同服务。": ["Dining and lodging come from the resort directory. Locations relative to lifts follow a past visitor guide. Hotel restaurants may offer different services to guests and visitors.","飲食・宿泊施設は公式一覧、リフトとの位置関係は過去の現地ガイドに基づきます。ホテルのレストランでは宿泊者と外来客でサービスが異なる場合があります。","La oferta procede del directorio de la estación y las referencias a los remontes de una guía anterior. Los hoteles pueden ofrecer servicios distintos a huéspedes y visitantes.","المطاعم والسكن من دليل المنتجع، ومواقعها بالنسبة للمصاعد من دليل سابق للزوّار. قد تختلف خدمات مطاعم الفنادق بين النزلاء والزوار."],
  "奥体中心": ["Olympic Center","オリンピックセンター","Centro Olímpico","المركز الأولمبي"],
  "山脚服务区 · C、E、G 索一带": ["Base services · Lifts C, E and G","山麓サービスエリア · C・E・Gリフト付近","Servicios de la base · Remontes C, E y G","خدمات السفح · المصاعد C وE وG"],
  "可在基地区寻找休息和餐饮服务。图钉取自 C 索下站，用来辨认这片区域。": ["Find food and a place to rest in the base area. The pin at lift C’s lower station marks the area.","山麓で休憩や食事ができます。ピンはこのエリアの目印となるCリフト山麓駅です。","En la base hay zonas de descanso y restaurantes. El marcador en la salida del remonte C sirve de referencia.","تتوفر أماكن للطعام والاستراحة عند السفح. تشير العلامة إلى محطة المصعد C السفلى لتحديد المنطقة."],
  "COMMUNE 幻师": ["COMMUNE Huanshi","COMMUNE 幻師","COMMUNE Huanshi","COMMUNE Huanshi"],
  "奥体中心片区": ["Olympic Center area","オリンピックセンター周辺","Zona del Centro Olímpico","منطقة المركز الأولمبي"],
  "度假区收录的自选餐酒吧，适合结束滑行后聚餐。店铺位置参考往季攻略，请核对当前楼层。": ["The resort lists this self-service bar and restaurant for après-ski meals. Its location is from a past guide, so please confirm the current floor.","公式一覧にあるセルフ式ダイニングバーで滑走後の食事を。位置は過去のガイドに基づくため現在のフロアをご確認ください。","La estación incluye este bar de autoservicio para comer tras esquiar. La ubicación procede de una guía anterior. Confirma la planta actual.","يورد المنتجع هذا المطعم والبار بالخدمة الذاتية لتناول الطعام بعد التزلج. الموقع من دليل سابق، فتحقق من الطابق الحالي."],
  "北美时光度假酒店": ["Beimei Shiguang Resort Hotel","北米時光リゾートホテル","Hotel Beimei Shiguang","فندق بيمي شيغوانغ"],
  "H 索下站片区": ["Near the base of lift H","Hリフト山麓駅周辺","Base del remonte H","قرب قاعدة المصعد H"],
  "从山脚看 H 索，可找到酒店所在片区。把酒店入口与雪道入口分开核对，尤其是携带大件行李时。": ["Look towards lift H from the base to locate the hotel area. Check the hotel entrance and slope access separately, especially with bulky luggage.","山麓からHリフトを目印にホテルの位置を確認できます。大きな荷物がある時は特に、ホテルの入口とゲレンデへの入口を別々に確認しましょう。","Desde la base, busca el remonte H para ubicar el hotel. Comprueba por separado la entrada al hotel y a las pistas, sobre todo si llevas mucho equipaje.","ابحث من السفح عن المصعد H لتحديد منطقة الفندق. تحقّق من مدخل الفندق ومدخل المسارات كل على حدة، خاصة مع الأمتعة الكبيرة."],
  "地中海餐厅": ["Mediterranean Restaurant","地中海レストラン","Restaurante Mediterráneo","مطعم البحر المتوسط"],
  "Club Med 北大湖度假村": ["Club Med Beidahu","クラブメッド北大湖","Club Med Beidahu","كلوب ميد بيداهو"],
  "北大湖度假区将该餐厅列在 Club Med 名下。到访前请确认预订方式与住客用餐权益。": ["Beidahu lists this restaurant at Club Med. Confirm how to book and what’s included for guests before visiting.","北大湖ではクラブメッド内のレストランとして案内されています。予約方法や宿泊者の食事特典は事前にご確認ください。","Beidahu sitúa el restaurante en Club Med. Confirma cómo reservar y qué incluye la estancia antes de ir.","يدرج بيداهو المطعم ضمن كلوب ميد. تحقّق من طريقة الحجز وما تشمله الإقامة من وجبات قبل الزيارة."],
  "北大湖 · 度假区商业与酒店": ["Beidahu · Shops and hotels","北大湖 · ショップとホテル","Beidahu · Comercios y hoteles","بيداهو · المتاجر والفنادق"],
  "66 滑雪 · 山脚片区实地攻略": ["66 Ski · Base area guide","66スキー · 山麓現地ガイド","66 Ski · Guía de la base","66 Ski · دليل السفح"],
  "北大湖 · 地中海餐厅": ["Beidahu · Mediterranean Restaurant","北大湖 · 地中海レストラン","Beidahu · Restaurante Mediterráneo","بيداهو · مطعم البحر المتوسط"],
}
