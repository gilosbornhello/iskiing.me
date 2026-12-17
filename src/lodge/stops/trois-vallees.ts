import type { Citation, Stop } from '../places'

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
