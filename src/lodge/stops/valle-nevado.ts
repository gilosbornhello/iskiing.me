import type { Citation, Stop } from '../places'

const zero: Citation = ['Valle Nevado · Bajo Zero','https://www.vallenevado.com/es/restaurant/bajo-zero/']
const transport: Citation = ['Valle Nevado · 缆车与票务','https://www.vallenevado.com/es/montana/ski/tickets-y-cuponeras/']
const base: Citation = ['Valle Nevado · 山地餐厅','https://www.vallenevado.com/es/montana/servicios-invierno/restaurantes-de-pista/']
const meal: Citation = ['Valle Nevado · La Fourchette','https://www.vallenevado.com/es/restaurant/la-fourchette/']

export default {
  headline:'在安第斯山看两端的露台',
  lead:'Valle Nevado 的山脚广场和半山餐厅由吊厢线相连。地图把这条线记作 Bajo Cero，餐厅使用的是 Bajo Zero。',
  tips:'订餐时核对西班牙语店名和山脚、半山的位置。计划乘缆车观光，请另查适用票种和回程时间。',
  refs:[base,transport],
  items:[
    {id:'zero',title:'Bajo Zero',kind:'food',location:'半山 · 吊厢线上站附近',
      note:'可以在半山露台休息，菜单有三明治、披萨和果汁。地图参照物是从基地区上来的吊厢线。',
      query:'Bajo Zero Valle Nevado Chile',terminal:['L4',1,'Bajo Cero'],refs:[zero,transport]},
    {id:'montanes',title:'El Montañés',kind:'food',location:'山脚 · Plaza La Góndola',
      note:'雪场往季餐饮介绍将这家店列在吊厢广场，供应烤物、披萨和小食。请核对本季营业情况。',
      query:'El Montañés Plaza La Góndola Valle Nevado',terminal:['L4',0,'Bajo Cero'],refs:[base,transport]},
    {id:'fourchette',title:'La Fourchette',kind:'food',location:'Valle Nevado 度假区',
      note:'法式餐厅。雪场网页提供餐饮介绍，当前未核实店铺坐标，可按店名查询。',
      query:'La Fourchette Valle Nevado Chile',refs:[meal]},
  ],
} satisfies Stop
