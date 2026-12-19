import type { Citation, Stop } from '../places'
import type { Lexicon } from '../../i18n/core'

const home: Citation = ['Afriski · 度假区','https://afriski.africa/']
const food: Citation = ['Afriski · Sky Restaurant','https://afriski.africa/sky-restaurant/']
const stay: Citation = ['Afriski · 住宿指南','https://afriski.africa/your-stay/']
const school: Citation = ['Afriski · 2025 雪季项目存档','https://afriski.africa/wp-content/uploads/2025/03/Winter-2025-Snow-Fun-Packages.pdf#page=2']

export default {
  headline:'莱索托高地的一条主坡',
  lead:'这座雪场的公开地图只记录了一条下滑轨迹和两条拖牵。可以先从主拖牵上站俯瞰雪坡，再按度假区公布的名称查餐厅和住宿。',
  tips:'南半球冬季与北半球错开。出发前先向度假区核对雪季、预订和抵达安排。下方往季项目仅供识别服务名称。',
  refs:[home,stay],
  items:[
    {id:'summit',title:'主拖牵上站',kind:'spot',location:'Afriski · 雪道高处',
      note:'依据公开轨迹选取的站区参照点。这里可以在模型里查看主坡方向和山脚位置。',
      terminal:['L1',1,'T 杆拖牵 1'],refs:[home]},
    {id:'sky',title:'Sky Restaurant',kind:'food',location:'Afriski Mountain Resort',
      note:'度假区介绍这家餐厅可望见雪坡，菜单有柴火披萨和热汤。请按餐厅原名核对位置。',
      query:'Sky Restaurant Afriski Mountain Resort Lesotho',refs:[food]},
    {id:'school',title:'Afriski 滑雪学校',kind:'service',location:'冬季课程与租赁咨询',
      note:'雪场往季冬季项目列有滑雪课程和器材租赁。新雪季的集合点、适龄范围与费用请向度假区确认。',
      query:'Afriski Mountain Resort Ski School Lesotho',refs:[school,home]},
  ],
} satisfies Stop

export const translations: Lexicon = {
  "Afriski 滑雪学校": ["Afriski Ski School","アフリスキ・スキースクール","Escuela de esquí de Afriski","مدرسة أفريسكي للتزلج"],
  "莱索托高地的一条主坡": ["One main slope in the Lesotho highlands","レソト高地のメインゲレンデ","Una pista principal en las tierras altas de Lesoto","منحدر رئيسي في مرتفعات ليسوتو"],
  "这座雪场的公开地图只记录了一条下滑轨迹和两条拖牵。可以先从主拖牵上站俯瞰雪坡，再按度假区公布的名称查餐厅和住宿。": ["The public map shows one run and two tows. Look down the slope from the top of the main tow, then search for food and lodging using the resort’s own names.","公開地図にあるのはコース1本と牽引リフト2本。メインリフトの山頂駅から斜面を見渡したら、公式の施設名で食事処や宿を探してみましょう。","El mapa público muestra una pista y dos arrastres. Mira la ladera desde lo alto del arrastre principal y busca dónde comer o dormir con los nombres que publica la estación.","تظهر على الخريطة العامة نزلة واحدة ومصعدا سحب. ألق نظرة من أعلى المصعد الرئيسي ثم ابحث عن المطاعم والسكن بالأسماء التي ينشرها المنتجع."],
  "南半球冬季与北半球错开。出发前先向度假区核对雪季、预订和抵达安排。下方往季项目仅供识别服务名称。": ["Winter here falls at a different time from the Northern Hemisphere. Check season dates, bookings and access with the resort before travelling. Past offers below only identify the services.","南半球の冬は北半球と時期が異なります。営業期間、予約、アクセスは出発前に施設へご確認ください。過去のプランはサービス名の参考用です。","El invierno austral no coincide con el del hemisferio norte. Confirma las fechas, las reservas y el acceso con la estación. Los programas de otros años sirven para identificar los servicios.","يختلف موعد الشتاء هنا عن نصف الكرة الشمالي. تأكد من الموسم والحجز والوصول مع المنتجع قبل السفر. ترد برامج المواسم الماضية للتعرّف على أسماء الخدمات فقط."],
  "主拖牵上站": ["Top of the main tow","メイン牽引リフト山頂駅","Llegada del arrastre principal","أعلى مصعد السحب الرئيسي"],
  "Afriski · 雪道高处": ["Afriski · Upper slope","Afriski · ゲレンデ上部","Afriski · Parte alta de la pista","Afriski · أعلى المنحدر"],
  "依据公开轨迹选取的站区参照点。这里可以在模型里查看主坡方向和山脚位置。": ["This station marker follows the public track. Use it to see where the main slope heads and where the base lies in the model.","公開軌跡から選んだ駅付近の目印です。模型でメインコースの向きと山麓の位置を確かめられます。","Esta referencia se basa en el trazado público. Permite ver en la maqueta la dirección de la pista principal y la ubicación de la base.","تستند علامة المحطة إلى المسار المنشور. منها يمكنك رؤية اتجاه المنحدر الرئيسي وموقع السفح في النموذج."],
  "度假区介绍这家餐厅可望见雪坡，菜单有柴火披萨和热汤。请按餐厅原名核对位置。": ["The resort describes slope views, wood-fired pizza and hot soup. Check the location using the restaurant’s original name.","公式案内によるとゲレンデを望む店で、薪窯ピザや温かいスープを楽しめます。元の店名で場所をご確認ください。","Según la estación, el restaurante tiene vistas a la pista y sirve pizza al horno de leña y sopa caliente. Comprueba la ubicación con el nombre original.","يذكر المنتجع أن المطعم يطل على المنحدر ويقدّم بيتزا على الحطب وحساءً ساخنًا. تحقّق من الموقع باسم المطعم الأصلي."],
  "冬季课程与租赁咨询": ["Winter lessons and rental enquiries","冬季レッスン・レンタル窓口","Consultas de clases y alquiler en invierno","استفسارات الدروس والتأجير الشتوي"],
  "雪场往季冬季项目列有滑雪课程和器材租赁。新雪季的集合点、适龄范围与费用请向度假区确认。": ["Past winter programmes included lessons and equipment rental. Ask the resort about this season’s meeting points, ages and prices.","過去の冬季プランにはレッスンと用具レンタルがありました。今季の集合場所、対象年齢、料金は施設へご確認ください。","En temporadas anteriores hubo clases y alquiler de material. Consulta con la estación los puntos de encuentro, las edades y los precios de esta temporada.","شملت البرامج الشتوية السابقة دروسًا وتأجير معدات. اسأل المنتجع عن نقاط اللقاء والأعمار والأسعار لهذا الموسم."],
  "Afriski · 度假区": ["Afriski · Resort","Afriski · リゾート","Afriski · Estación","Afriski · المنتجع"],
  "Afriski · 住宿指南": ["Afriski · Where to stay","Afriski · 宿泊案内","Afriski · Alojamiento","Afriski · دليل السكن"],
  "Afriski · 2025 雪季项目存档": ["Afriski · Winter 2025 archive","Afriski · 2025年冬季プラン記録","Afriski · Archivo del invierno de 2025","Afriski · أرشيف شتاء 2025"],
}
