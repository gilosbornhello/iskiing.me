import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const office = 'https://www.dolomitisuperski.com/en/experiences/services/dolomites-a-z/Alta-Badia/'
const lounge: Citation = ['Dolomiti Superski · Piz Boé',office+'Piz-Boe-Alpine-Lounge']
const cabin: Citation = ['Dolomiti Superski · Boconara',office+'Rifugio-Boconara']
const hut: Citation = ['Dolomiti Superski · Edelweiss',office+'Rifugio-Edelweiss']
const overview: Citation = ['Alta Badia · Col Alto','https://www.dolomitisuperski.com/en/outdoor~Escursione-da-Corvara-all-altipiano-Col-Alt-Pralongia_810055914~']

export default {
  headline:'在阿尔塔巴迪亚找一间山屋',
  lead:'多洛米蒂地图跨越多个山谷。这里从 Corvara 和 Colfosco 两个村庄附近选了几处山屋，可以先在上山线里搜 Boè 或 Col Alto，缩小查看范围。',
  tips:'同一个地点可能同时有意大利语、德语和拉丁语名称。预订晚餐时，记得向山屋确认交通和回程。',
  refs:[lounge,hut],
  items:[
    {id:'boe',title:'Piz Boé Alpine Lounge',kind:'food',location:'Corvara · Boè 缆车上站旁',
      note:'这间现代山屋毗邻 Boè 上站，设有休息区和不同形式的餐食服务。预约前确认具体用餐区。',
      query:'Piz Boé Alpine Lounge Corvara Alta Badia',terminal:['L9',1,'Boè'],refs:[lounge]},
    {id:'col-alto',title:'Col Alto',kind:'spot',location:'Corvara · 缆车眺望点',
      note:'从村庄上方辨认 Col Alto 站区和高原。该参照点取自缆车上站，冬季通行安排请查雪场公告。',
      query:'Col Alto Corvara Alta Badia',terminal:['L164',1,'Col Alto'],refs:[overview]},
    {id:'boconara',title:'Rifugio Boconara',kind:'food',location:'Alta Badia · Corvara',
      note:'这间山屋供应以本地食材制作的传统餐食。请按原名搜索并核对所在山谷。',
      query:'Rifugio Boconara Corvara',refs:[cabin]},
    {id:'edelweiss',title:'Rifugio Edelweiss',kind:'food',location:'Alta Badia · Colfosco',
      note:'山屋介绍列有需预订的冬季晚餐。日期和接送安排请先向店方确认。',
      query:'Rifugio Edelweiss Colfosco Alta Badia',refs:[hut]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "在阿尔塔巴迪亚找一间山屋": ["Find a mountain hut in Alta Badia","アルタ・バディアの山小屋を探す","Busca un refugio en Alta Badia","اعثر على استراحة جبلية في ألتا باديا"],
  "多洛米蒂地图跨越多个山谷。这里从 Corvara 和 Colfosco 两个村庄附近选了几处山屋，可以先在上山线里搜 Boè 或 Col Alto，缩小查看范围。": ["The Dolomites map spans several valleys. These huts are near the villages of Corvara and Colfosco. Search for Boè or Col Alto in the lift list to narrow your view.","ドロミーティの地図は複数の谷にまたがります。ここではコルヴァーラとコルフォスコの村に近い山小屋を紹介します。リフト一覧で Boè または Col Alto を検索すると、周辺を絞り込めます。","El mapa de los Dolomitas abarca varios valles. Estos refugios están cerca de Corvara y Colfosco. Busca Boè o Col Alto en la lista de remontes para centrar la vista.","تغطي خريطة الدولوميت عدة وديان. تقع هذه الاستراحات قرب قريتي كورفارا وكولفوسكو. ابحث عن Boè أو Col Alto في قائمة المصاعد لتحديد المنطقة."],
  "同一个地点可能同时有意大利语、德语和拉丁语名称。预订晚餐时，记得向山屋确认交通和回程。": ["A place may have Italian, German and Ladin names. When booking dinner, ask the hut about getting there and back.","同じ場所にイタリア語、ドイツ語、ラディン語の名前があることも。夕食の予約時に、山小屋までの往復手段も確認しましょう。","Un lugar puede tener nombres en italiano, alemán y ladino. Al reservar la cena, pregunta en el refugio cómo llegar y volver.","قد تكون للمكان أسماء بالإيطالية والألمانية واللادينية. عند حجز العشاء اسأل الاستراحة عن وسائل الذهاب والعودة."],
  "Corvara · Boè 缆车上站旁": ["Corvara · Beside the upper Boè station","コルヴァーラ · Boè 山頂駅の隣","Corvara · Junto a la estación superior de Boè","كورفارا · بجوار محطة Boè العليا"],
  "这间现代山屋毗邻 Boè 上站，设有休息区和不同形式的餐食服务。预约前确认具体用餐区。": ["This modern hut beside the upper Boè station has a lounge and several dining options. Check the dining area before booking.","Boè 山頂駅に隣接するモダンな山小屋。ラウンジと複数の食事スペースがあります。予約時に利用するエリアを確認しましょう。","Este refugio moderno junto a la estación superior de Boè ofrece una zona de descanso y varias opciones para comer. Confirma el comedor antes de reservar.","تضم هذه الاستراحة الحديثة المجاورة لمحطة Boè العليا صالة للراحة وعدة خيارات لتناول الطعام. تأكد من قاعة الطعام قبل الحجز."],
  "Corvara · 缆车眺望点": ["Corvara · Gondola viewpoint","コルヴァーラ · ゴンドラの展望地点","Corvara · Mirador del telecabina","كورفارا · مطل التلفريك"],
  "从村庄上方辨认 Col Alto 站区和高原。该参照点取自缆车上站，冬季通行安排请查雪场公告。": ["Look above the village for the Col Alto station and plateau. The marker uses the upper station. Check resort notices for winter access.","村の上方に Col Alto の駅と高原が見えます。ピンは山頂駅の位置です。冬季のアクセスはスキー場のお知らせをご確認ください。","Desde lo alto del pueblo se distinguen la estación de Col Alto y la meseta. El marcador indica la estación superior. Consulta los avisos de la estación de esquí sobre el acceso en invierno.","فوق القرية تظهر محطة Col Alto والهضبة. تشير العلامة إلى المحطة العليا. راجع إعلانات المنتجع لمعرفة سبل الوصول شتاءً."],
  "这间山屋供应以本地食材制作的传统餐食。请按原名搜索并核对所在山谷。": ["The hut serves traditional dishes made with local ingredients. Search by its original name and check the valley.","地元の食材を使った伝統料理が楽しめます。原語名で検索し、どの谷にあるか確認しましょう。","El refugio sirve platos tradicionales con ingredientes locales. Búscalo por su nombre original y comprueba en qué valle está.","تقدم الاستراحة أطباقًا تقليدية بمكونات محلية. ابحث باسمها الأصلي وتحقق من الوادي الذي تقع فيه."],
  "山屋介绍列有需预订的冬季晚餐。日期和接送安排请先向店方确认。": ["The hut lists winter dinners by reservation. Ask about dates and transfers in advance.","冬の夕食は予約制と案内されています。日程と送迎を事前に山小屋にご確認ください。","El refugio ofrece cenas de invierno con reserva previa. Consulta las fechas y los traslados con antelación.","تعلن الاستراحة عن وجبات عشاء شتوية بالحجز المسبق. استفسر مسبقًا عن المواعيد وخدمة النقل."],
}
