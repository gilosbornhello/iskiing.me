import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const ski: Citation = ['66 滑雪 · 东西区与索道','https://66ski.com/pages/guides/hemuguide.html']
const summit: Citation = ['国家体育总局 · 山地服务设施','https://www.sport.gov.cn/n14471/n14502/n14536/c24875558/content.html']
const hotel: Citation = ['希尔顿 · 位置与住宿','https://www.hilton.com.cn/altayhemu']
const kitchen: Citation = ['希尔顿 · 餐厅与大堂吧','https://www.hilton.com.cn/zh-CN/hotel/altay/hilton-altay-aathihi/dining3815.html']

export default {
  headline:'云霄峰下，先分清东西区',
  lead:'相约山脚时，告诉同伴是东区还是西区。地图里可从东区的 1 号索道向高处看，也可先找到西区 3 号索道附近的雪具大厅。',
  tips:'两边大厅相隔一段距离。预约接驳或租还装备前，核对订单上的服务点和回程安排。山顶设施与云霄峰观光安排以当季公告为准。',
  refs:[summit,ski],
  items:[
    {id:'west',title:'西区雪具大厅',kind:'service',location:'3 号索道下站片区',
      note:'适合作为西区集合的参照物。大厅外有魔毯区，图钉取自 3 号索道下站。',
      query:'吉克普林滑雪场 西区雪具大厅',terminal:['L5',0,'3号索道'],refs:[ski,hotel]},
    {id:'summit',title:'云霄峰',kind:'spot',location:'高山站区 · 观光参照',
      note:'从东区缆车往上看，顶端两条上山线在同一山脊附近结束。图钉标示山顶站区，实际峰顶和观景区请按现场标志辨认。',
      query:'禾木吉克普林 云霄峰',terminal:['L1',1,'7号索道'],refs:[summit,ski]},
    {id:'kitchen',title:'厨艺全日制餐厅',kind:'food',location:'阿勒泰禾木希尔顿酒店',
      note:'酒店在西区大厅南侧约 200 米。订餐前向酒店确认当日餐段及是否对外开放。',
      query:'阿勒泰禾木希尔顿酒店 厨艺全日制餐厅',refs:[kitchen,hotel]},
    {id:'lobby',title:'思 · 大堂吧',kind:'cafe',location:'阿勒泰禾木希尔顿酒店',
      note:'赶车前可询问酒店大堂吧的外带选项。请按酒店名称确认目的地。',
      query:'阿勒泰禾木希尔顿酒店 思大堂吧',refs:[kitchen]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "云霄峰下，先分清东西区": ["East or west? Meeting below Yunxiao Peak","雲霄峰の麓で待ち合わせるなら東西の確認を","Al pie del pico Yunxiao, ¿este u oeste?","عند سفح قمة يونشياو، شرقًا أم غربًا؟"],
  "相约山脚时，告诉同伴是东区还是西区。地图里可从东区的 1 号索道向高处看，也可先找到西区 3 号索道附近的雪具大厅。": ["When meeting at the base, tell your group which side to use. On the map, trace lift 1 up from the east side or find the ski lodge near lift 3 on the west side.","麓で集合する際は東西どちらかを伝えましょう。地図上で東エリアの1号リフトを上にたどるか、西エリアの3号リフト近くのスキーセンターを探してみましょう。","Si quedas al pie de la montaña, indica a tu grupo en qué zona. En el mapa puedes seguir el remonte 1 desde el este o buscar el centro de esquí junto al remonte 3 en el oeste.","عند اللقاء في الأسفل حدّد للمجموعة الجهة الشرقية أو الغربية. تتبّع على الخريطة مسار المصعد 1 صعودًا من الشرق أو ابحث عن مركز معدات التزلج قرب المصعد 3 غربًا."],
  "两边大厅相隔一段距离。预约接驳或租还装备前，核对订单上的服务点和回程安排。山顶设施与云霄峰观光安排以当季公告为准。": ["The two lodges are some distance apart. Check the service point and your return arrangements before booking a shuttle or renting or returning equipment. See seasonal notices for summit facilities and visits to Yunxiao Peak.","東西のセンターは離れています。送迎予約や用具のレンタル・返却の前に予約内容の窓口と帰りの交通手段を確認してください。山頂の施設と雲霄峰の観光についてはシーズンごとの案内をご覧ください。","Los dos centros están separados. Antes de reservar un traslado, alquilar o devolver material, comprueba el punto de servicio y el regreso en tu reserva. Consulta los avisos de temporada sobre las instalaciones de la cima y las visitas al pico Yunxiao.","تفصل مسافة بين المركزين. تحقّق من نقطة الخدمة وترتيبات العودة في حجزك قبل طلب النقل أو استئجار المعدات أو إعادتها. راجع إعلانات الموسم عن مرافق القمة وزيارات يونشياو."],
  "西区雪具大厅": ["West ski lodge","西エリア・スキーセンター","Centro de esquí del oeste","مركز معدات التزلج الغربي"],
  "3 号索道下站片区": ["Near the base of lift 3","3号リフト山麓駅周辺","Junto a la base del remonte 3","قرب المحطة السفلى للمصعد 3"],
  "适合作为西区集合的参照物。大厅外有魔毯区，图钉取自 3 号索道下站。": ["A useful meeting point on the west side. The conveyor lifts are outside the lodge. The pin marks the lower station of lift 3.","西エリアで集合する際の目印。センターの外にはスノーエスカレーターがあり、ピンは3号リフトの山麓駅を示します。","Un punto de encuentro en el oeste. Hay cintas transportadoras frente al centro. El marcador señala la estación inferior del remonte 3.","معلم مناسب للقاء في الغرب. توجد سيور نقل أمام المركز وتشير العلامة إلى المحطة السفلى للمصعد 3."],
  "云霄峰": ["Yunxiao Peak","雲霄峰","Pico Yunxiao","قمة يونشياو"],
  "高山站区 · 观光参照": ["Upper station area · Viewpoint reference","山頂駅周辺 · 展望スポットの目印","Zona de la estación superior · Referencia del mirador","منطقة المحطة العليا · دليل للمطل"],
  "从东区缆车往上看，顶端两条上山线在同一山脊附近结束。图钉标示山顶站区，实际峰顶和观景区请按现场标志辨认。": ["Looking up from the east gondola, the two highest lifts end near the same ridge. The pin marks the upper stations. Follow signs on site for the summit and viewing area.","東側のゴンドラから上を見ると、最上部の2本のリフトが同じ尾根の近くに到着します。ピンは山頂駅付近を示します。山頂と展望エリアは現地の標識をご確認ください。","Desde el telecabina del este se ve que los dos remontes más altos terminan cerca de la misma cresta. El marcador señala las estaciones superiores. Sigue las señales hasta la cima y el mirador.","من التلفريك الشرقي ترى أن أعلى مصعدين ينتهيان قرب الحافة الجبلية نفسها. تحدد العلامة منطقة المحطات العليا. اتبع اللافتات للوصول إلى القمة والمطل."],
  "厨艺全日制餐厅": ["Chuyi · All-day dining","厨芸・オールデイダイニング","Chuyi · Restaurante de todo el día","تشوي · مطعم طوال اليوم"],
  "阿勒泰禾木希尔顿酒店": ["Hilton Altay Hemu","ヒルトン・アルタイ・ホム","Hilton Altay Hemu","هيلتون ألتاي هيمو"],
  "酒店在西区大厅南侧约 200 米。订餐前向酒店确认当日餐段及是否对外开放。": ["The hotel is about 200 m south of the west lodge. Before booking, ask the hotel about meal times and whether visitors are welcome that day.","ホテルは西エリアのセンターから南へ約200 m。予約前に当日の営業時間と宿泊者以外の利用可否をホテルに確認しましょう。","El hotel se encuentra a unos 200 m al sur del centro oeste. Antes de reservar, pregunta por los horarios del día y si se admite a quienes no se alojan en el hotel.","يقع الفندق على بُعد نحو 200 م جنوب المركز الغربي. قبل الحجز اسأل عن مواعيد تقديم الوجبات وإمكانية استقبال غير النزلاء في ذلك اليوم."],
  "思 · 大堂吧": ["Si · Lobby lounge","思・ロビーラウンジ","Si · Bar del vestíbulo","سي · ردهة الفندق"],
  "赶车前可询问酒店大堂吧的外带选项。请按酒店名称确认目的地。": ["In a hurry? Ask the lobby lounge about takeaway options. Confirm your destination using the hotel name.","出発を急ぐときはロビーラウンジでテイクアウトについて聞いてみましょう。行き先はホテル名で確認してください。","Si vas con prisa, pregunta en el bar del vestíbulo por las opciones para llevar. Confirma el destino con el nombre del hotel.","إن كنت على عجلة فاسأل في ردهة الفندق عما يمكنك أخذه معك. تأكد من الوجهة باستخدام اسم الفندق."],
  "国家体育总局 · 山地服务设施": ["General Administration of Sport of China · Mountain facilities","中国国家体育総局 · 山岳施設","Administración General del Deporte de China · Servicios de montaña","الهيئة العامة للرياضة في الصين · مرافق الجبل"],
  "66 滑雪 · 东西区与索道": ["66 Ski · East and west areas and lifts","66スキー · 東西のエリアとリフト","66 Ski · Sectores este y oeste y remontes","66 Ski · المنطقتان الشرقية والغربية والمصاعد"],
  "希尔顿 · 位置与住宿": ["Hilton · Location and lodging","ヒルトン · 場所と宿泊","Hilton · Ubicación y alojamiento","هيلتون · الموقع والإقامة"],
  "希尔顿 · 餐厅与大堂吧": ["Hilton · Dining and lobby lounge","ヒルトン · レストランとロビーラウンジ","Hilton · Restaurante y bar del vestíbulo","هيلتون · المطعم والردهة"],
}
