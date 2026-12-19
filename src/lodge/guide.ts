import { direction, lang, localize, t } from '../i18n/core'
import { mappedStops, villageFile, villageIds } from '../data/series'
import { type Directory, type ResortSide, sideName, meters } from './domain'
import { type Place, type Source, type Stop } from './places'
import { citations, data, esc, external, glyph, meter, pressed, tool, placeGlyph } from './widgets'

const gate = (key: string, title: string, trails: string[]) =>
  `<div class="lod-gate">
    <button type="button" ${data('cross',key)}>
      ${glyph('swap',17)}<span><b>${t(title)}</b><small>${trails.map(localize).join(direction==='rtl'?' ← ':' → ')}</small></span>${glyph('right',15)}
    </button>
    ${tool('gate',t('定位{trail}',{trail:localize(trails[1])}),'pin',{value:key,text:'定位',size:15})}
  </div>`
export function gates() {
  return `<div class="lod-gates">
    ${gate('WY','从万龙去云顶',['长龙道','山丹丹','芍药花'])}
    ${gate('YW','从云顶去万龙',['芍药花','翠菊花','长龙道'])}
  </div>`
}

function topic(title: string, body: string, links: Source[], open = false) {
  return `<details class="lod-topic" data-topic="${esc(title)}" ${open ? 'open' : ''}>
    <summary>${title}${glyph('down',16)}</summary>
    <div>${body}${citations(links)}</div></details>`
}

function poi(key: string, title: string) {
  return `<button type="button" class="lod-inline" ${data('place',key)}>${glyph('pin',13)}${esc(title)}</button>`
}

function localGuide(side: ResortSide) {
  if (side === 'wanlong') return [
    topic('取票、租赁与存板',`<p>${t('先到 {whall}。取票机在大厅一层，能否自助取卡请看订单。领取雪具时一起问清归还时段。',{whall:poi('whall','万龙雪具大厅')})}</p>
      <p>${t('大厅储物柜与 {storage} 分开。需要过夜寄存时，提前核实尺寸、空位与费用。',{storage:poi('storage','雪板寄存处')})}</p>`,['stay','hall'],true),
    topic('上山前后在哪里吃',`<p>${t('想在山脚快速补给，可在大厅附近找 {sunshine}。到了红花梁山顶，可留意 {cabin} 的简餐。',{sunshine:poi('sunshine','阳光快餐厅'),cabin:poi('cabin','万龙木屋')})}</p>
      <p>${t('住在双龙酒店，可向前台询问 {buffet} 的自助餐时段。',{buffet:poi('buffet','双龙食府')})}</p>`,['stay','lodge']),
    topic('住宿与雪校',`<p>${t('{dragon} 临近雪具大厅。东侧住宿区另有 {twin} 与 {sheng}。',{dragon:poi('dragon','龙宫酒店'),twin:poi('twin','双龙酒店'),sheng:poi('sheng','盛龙公寓')})}</p>
      <p>万龙滑雪学校提供教学和青少年滑雪营。预约时请确认课程是否包含雪票与装备。</p>`,['stay','wanlong']),
    topic('怎样抵达万龙',`<p>目的地是河北省张家口市崇礼区红花梁。万龙官网列有崇礼站摆渡接驳。出发前请查当季车次和实际停靠点。</p>
      <p>${t('自驾可以先查 {lotw}，再按现场指引进场。',{lotw:poi('lotw','龙宫酒店附近停车区')})}</p>
      <p>万龙客服 <a dir="ltr" href="tel:03134618888">0313-4618888</a></p>`,['wanlong','services']),
  ].join('')
  return [
    topic('租雪具与找大厅',`<p>${t('从 {ylodge} 进入滑雪大厅。往季公告把 {yrental} 标在酒店二层，南翼也曾增设租赁点。',{ylodge:poi('ylodge','云顶大酒店'),yrental:poi('yrental','雪具租赁区')})}</p>
      <p>先看订单上的领取地点、雪具范围和归还时段。有授课需求可向云顶滑雪学校咨询。</p>`,['rental','school'],true),
    topic('山顶和酒店的餐厅',`<p>${t('1 索、6 索上站附近有 {jinhua}，适合看山景、吃简餐。两站之间的山脊平缓，模拟规划将跨站移动单列为接续，距离按直线估算。',{jinhua:poi('jinhua','金花阁')})}</p>
      <p>${t('酒店三层有两种选择。想喝咖啡或吃披萨，找 {lake}。川味热菜可看 {qinglong}。',{lake:poi('lake','蓝湖餐厅'),qinglong:poi('qinglong','青龙餐厅')})}</p>`,['food','ridge']),
    topic('选择住宿片区',`<p>${t('滑雪大厅在 {ylodge}，南侧还有 {ysouth}。想从 22 索附近出发，可以先查看 {ytown}。',{ylodge:poi('ylodge','云顶大酒店'),ysouth:poi('ysouth','南翼公寓'),ytown:poi('ytown','太子滑雪小镇')})}</p>`,['hotel','rental']),
    topic('怎样抵达云顶',`<p>目的地是河北省张家口市崇礼区密苑云顶。云顶曾提供太子城站接驳，也公布过北京机场和北京南站的直通车。</p>
      <p>往季公告仅供辨认站点。发车安排、预约与费用请向运营方确认。</p>
      <p>景区客服 <a dir="ltr" href="tel:4001681234">400-168-1234</a></p>`,['transit','bus','contact']),
  ].join('')
}

export function sourcesText(dir: Directory) {
  const file=villageFile(dir.id)
  return `<p>${t('雪道和上山线按地图分段统计。同名的上段、下段与共享路段可能分别计数。')}${lang==='zh'||lang==='ja'?'':' '}${t(dir.indoor ? '模拟高差取单条模型雪道的最大高差。' : '总高差取场区最高与最低记录点之差。')}</p>
    ${dir.site ? `<p>2026-12-16 数据快照。线路来自 OpenSkiData / OpenSkiMap，含 © OpenStreetMap 贡献者、Skimap.org、Who's On First 与 © Mapterhorn 数据。</p>
    <p>${t(dir.site.area.indoor ? '室内场地的部分坡度采用模拟值。' : dir.site.area.dem ? '地形结合高程数据建模。' : '地形由已记录的线路高程插值生成。')} ${t('雪况、光照和滑手为场景模拟。')}</p>
      ${villageIds.includes(dir.id) ? '<p>部分建筑按公开轮廓生成，楼层、屋顶与立面为示意。</p>' : ''}
      ${citations(['data','ski','osm'])}<div class="lod-links">${external('/global/sources.json','数据清单')}${file ? external(file,'地点与建筑数据') : ''}${external('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')}</div>` :
      `<p>云顶微缩版采用公开雪道参数和模型复原轨迹。个别区域按图估算，路线长度、落差与滑行距离可能不同。</p>${citations(['genting','osm'])}`}
    <p>轨迹、地标及联滑衔接只用于虚拟体验。请按当地雪场的开放公告和现场指示出行。</p>`
}

function highlights(stop: Stop) {
  return `<section class="lod-feature">
    <h3>${esc(stop.headline)}</h3><p>${esc(stop.lead)}</p>
    ${stop.items.map(item => `<button type="button" ${data('place',item.id)}>
      <span class="lod-place-glyph ${item.kind}">${glyph(placeGlyph[item.kind],18)}</span>
      <span><b>${esc(item.title)}</b><small>${esc(item.location)}</small></span>${glyph('right',16)}
    </button>`).join('')}
    <p>${esc(stop.tips)}</p>${citations(stop.refs)}
  </section>`
}

export function guide(dir: Directory, side: ResortSide, stop?: Stop, spotlight='') {
  const local = dir.sides.length > 0
  const choices = dir.sides.length === 2 ? `<div class="lod-choice">
    ${dir.sides.map(s => `<button type="button" ${data('side',s)} ${pressed(s===side)}>${s === 'genting' ? '密苑云顶' : '万龙'}</button>`).join('')}</div>` : ''
  const link = dir.id === 'chongli'
    ? gates() : dir.id === 'yunding' ? tool('area','打开云顶的全球地图版','earth',{value:'genting',text:'切换到全球地图版',cls:'lod-wide'})
    : tool('area','查看万龙和云顶的联滑路线','swap',{value:'chongli',text:'打开万龙 × 云顶双场地图',cls:'lod-wide'})
  return `<div class="lod-guide">
    ${choices}
    <div class="lod-guide-prompt">
      ${tool('traffic','查看交通站点','train',{text:'交通站点'})}
      ${tool('navigate','在地图中查找雪场','navigate',{text:'查找雪场',value:side})}
    </div>
    ${spotlight}
    ${local ? localGuide(side) : stop ? highlights(stop) : spotlight ? '' : `<h3>${esc(dir.site?.area.local || dir.name)}</h3><p>${esc(dir.region)}</p>
      ${topic('在地图上找入口',`<p>从上山线列表选择缆车，可查下站与上站位置。站点依据公开轨迹推算，不代表售票、租赁或停车入口。</p>
        <p>${mappedStops.includes(dir.id)?'打开「地点」按名称或类别查找附近的地图标注。详情页可查看来源和邻近的上山线。营业情况请向当地运营方确认。':'本场尚无经核实的餐饮和租赁目录。可在交通站点中对照周边车站，再向当地运营方确认。'}</p>`,['ski'],true)}`}
    ${local ? topic('双场联滑与雪票',`<p>两个方向使用不同的连接道。单场票、通滑票的使用范围不同，出发前请确认通行权限、开放状态和返程安排。</p>${link}`,['link']) : ''}
    ${topic('地图与资料来源',sourcesText(dir),[])}
  </div>`
}

export function placeDetail(place: Place, list: Place[], dir: Directory, fromGuide = false) {
  const neighbours = list.filter(p => place.anchor && place.anchor === p.anchor && p !== place)
  const line = place.route ? dir.lines.get(place.route) : undefined
  return `<div class="lod-scroll lod-inset">
    <div class="lod-subtitle">${tool('back',fromGuide ? '返回指南' : '返回地点列表','left',{text:fromGuide ? '指南' : '地点'})}
      ${tool('share','分享地点','share')}</div>
    <h2 class="lod-title">${glyph(placeGlyph[place.kind],23)}${esc(place.title)}</h2>
    <p class="lod-address">${esc([sideName(place.side),place.location].filter(Boolean).map(localize).join(' · '))}</p>
    <p class="lod-description">${esc(place.note)}</p>
    ${place.position && place.geo ? `<div class="lod-coords">
      ${meter(place.geo[1].toFixed(5)+'°','纬度')}${meter(place.geo[0].toFixed(5)+'°','经度')}
      ${meter(meters(place.position[1]+dir.atlas.datum),'模型海拔')}</div>
      <p class="lod-hint">${esc(place.reference || (dir.site && dir.sides.length && place.osm ?
        '图钉标示建筑或片区。建筑外观为示意，入口及营业情况请向现场核实。' :
        '图钉按建筑、片区或轨迹标注。当前位置与营业情况请向现场核实。'))}</p>` :
      '<p class="lod-hint">尚无可核实的图钉位置。可用名称搜索，请核对结果。</p>'}
    ${tool('navigate','在外部地图查找地点','navigate',{text:place.position ? '在地图查找' : '按名称搜索',cls:'lod-wide',value:place.id})}
    ${line ? tool('pick','查看线路','route',{value:line.key,text:line.label,cls:'lod-wide'}) : ''}
    ${neighbours.length ? '<h3>同一片区</h3><div class="lod-inline-list">'+neighbours.map(p => poi(p.id,p.title)).join('')+'</div>' : ''}
    <h3>位置与资料</h3>${citations(place.refs,place.osm)}
  </div>`
}
