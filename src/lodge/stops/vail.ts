import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const food: Citation = ['Vail Mountain · 山上餐饮','https://www.vail.com/explore-the-resort/during-your-stay/dining.aspx']
const tenth: Citation = ['Vail Mountain · The 10th','https://www.vail.com/explore-the-resort/during-your-stay/dining/the-10th.aspx']
const visit: Citation = ['Vail Mountain · 营业安排','https://www.vail.com/explore-the-resort/about-the-resort/hours-of-operation.aspx']

export default {
  headline:'从两条吊厢线选择山景午餐',
  lead:'Gondola One 到达 Mid Vail。另一侧的 Eagle Bahn Gondola 通往 Eagle’s Nest。先看清吊厢线的名字，再约山上的碰面地点。',
  tips:'The 10th 提供桌餐，雪场建议提前预订。各餐厅和索道的营业时段分开公布。',
  refs:[food,visit],
  items:[
    {id:'tenth',title:'The 10th',kind:'food',location:'Gondola One 上站 · Mid Vail 对面',
      note:'山上桌餐，预订前请核对季节菜单和上山方式。图钉与 Mid Vail 共用站区。',
      query:'The 10th Vail Mountain',terminal:['L1',1,'Gondola One'],refs:[tenth,food]},
    {id:'mid-vail',title:'Mid Vail',kind:'spot',location:'Gondola One 上站',
      note:'在这处餐饮与观景区可以看到 Gore Range。短暂停靠或约同伴集合时可用 Mid Vail 作参照。',
      query:'Mid Vail Mountain Dining',terminal:['L1',1,'Gondola One'],refs:[food]},
    {id:'eagle',title:'Eagle’s Nest Marketplace',kind:'food',location:'Eagle Bahn Gondola 上站',
      note:'山顶午餐区可眺望 Mount of the Holy Cross。与 Gondola One 顶站的餐厅相隔一段距离。',
      query:'Eagle’s Nest Marketplace Vail Colorado',terminal:['L2',1,'Eagle Bahn Gondola'],refs:[food]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "Gondola One 上站": ["Gondola One upper station","Gondola One 山頂駅","Estación superior de Gondola One","محطة Gondola One العليا"],
  "Eagle Bahn Gondola 上站": ["Eagle Bahn Gondola upper station","Eagle Bahn Gondola 山頂駅","Estación superior de Eagle Bahn Gondola","محطة Eagle Bahn Gondola العليا"],
  "从两条吊厢线选择山景午餐": ["Two gondolas to lunch with a view","2本のゴンドラで山の景色とランチを","Dos telecabinas para comer con vistas","تلفريكان لغداء بإطلالة جبلية"],
  "Gondola One 到达 Mid Vail。另一侧的 Eagle Bahn Gondola 通往 Eagle’s Nest。先看清吊厢线的名字，再约山上的碰面地点。": ["Gondola One takes you to Mid Vail. On the other side, Eagle Bahn Gondola goes to Eagle’s Nest. Check the gondola name before picking a meeting point on the mountain.","Gondola One は Mid Vail へ、反対側の Eagle Bahn Gondola は Eagle’s Nest へ。山の上での待ち合わせはゴンドラ名を確認してから決めましょう。","Gondola One te lleva a Mid Vail. Al otro lado, Eagle Bahn Gondola llega a Eagle’s Nest. Comprueba el nombre del telecabina antes de elegir un punto de encuentro en la montaña.","ينقلك Gondola One إلى Mid Vail، وفي الجانب الآخر يصل Eagle Bahn Gondola إلى Eagle’s Nest. تأكد من اسم التلفريك قبل الاتفاق على مكان اللقاء في الجبل."],
  "The 10th 提供桌餐，雪场建议提前预订。各餐厅和索道的营业时段分开公布。": ["The 10th offers table service. The resort recommends booking ahead. Restaurant and lift hours are listed separately.","The 10th はテーブルサービスのレストラン。スキー場は事前予約を勧めています。各店とリフトの営業時間は別々に掲載されています。","The 10th ofrece servicio de mesa. La estación recomienda reservar con antelación. Los horarios de restaurantes y remontes se publican por separado.","يقدّم The 10th خدمة على الطاولات ويوصي المنتجع بالحجز المسبق. تُنشر مواعيد المطاعم والمصاعد كل على حدة."],
  "Gondola One 上站 · Mid Vail 对面": ["Gondola One upper station · Across from Mid Vail","Gondola One 山頂駅 · Mid Vail の向かい","Estación superior de Gondola One · Frente a Mid Vail","محطة Gondola One العليا · مقابل Mid Vail"],
  "山上桌餐，预订前请核对季节菜单和上山方式。图钉与 Mid Vail 共用站区。": ["Table service on the mountain. Check the seasonal menu and how to get up before booking. The pin shares the Mid Vail station area.","山上のテーブルサービスの店。予約前に季節のメニューとアクセスをご確認ください。ピンは Mid Vail と同じ駅付近です。","Servicio de mesa en la montaña. Consulta el menú de temporada y cómo subir antes de reservar. El marcador coincide con el de Mid Vail.","خدمة على الطاولات في الجبل. راجع قائمة الموسم وطريقة الصعود قبل الحجز. تشترك العلامة مع Mid Vail في موقع المحطة."],
  "在这处餐饮与观景区可以看到 Gore Range。短暂停靠或约同伴集合时可用 Mid Vail 作参照。": ["Enjoy views of the Gore Range from this dining area. Use Mid Vail as a landmark for a quick stop or a meetup.","ゴア山脈を望む食事・展望エリア。ひと休みや待ち合わせには Mid Vail が目印になります。","Desde esta zona de restaurantes se ve la cordillera Gore. Usa Mid Vail como referencia para descansar o reunirte con tu grupo.","تطل منطقة المطاعم هذه على سلسلة جبال غور. استدلّ باسم Mid Vail للاستراحة أو لقاء الأصدقاء."],
  "山顶午餐区可眺望 Mount of the Holy Cross。与 Gondola One 顶站的餐厅相隔一段距离。": ["The summit lunch area overlooks Mount of the Holy Cross. It is some distance from the restaurants at the top of Gondola One.","山頂のランチエリアからは Mount of the Holy Cross を一望できます。Gondola One 山頂駅のレストランとは離れています。","Desde la zona de almuerzo de la cima se ve Mount of the Holy Cross. Queda a cierta distancia de los restaurantes de la estación superior de Gondola One.","تطل منطقة الغداء في القمة على جبل Mount of the Holy Cross. تفصلها مسافة عن مطاعم محطة Gondola One العليا."],
  "Vail Mountain · 山上餐饮": ["Vail Mountain · On-mountain dining","ベイルマウンテン · 山上のレストラン","Vail Mountain · Restaurantes de montaña","Vail Mountain · مطاعم الجبل"],
  "Vail Mountain · 营业安排": ["Vail Mountain · Hours of operation","ベイルマウンテン · 営業時間","Vail Mountain · Horarios de apertura","Vail Mountain · ساعات العمل"],
}
