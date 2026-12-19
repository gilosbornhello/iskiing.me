import type { Vector } from '../data/resorts'
import { lang, localize, t } from '../i18n/core'
import type { HeightField } from '../scene/field'
import { compact, sideName, type Directory, type ResortSide } from './domain'
import type { Roof } from './settlement'

export const sources = {
  stay: ['万龙 · 酒店与餐饮', 'https://www.wlski.com/stay'],
  wanlong: ['万龙 · 雪场与交通', 'https://www.wlski.com/products'],
  services: ['万龙 · 官方服务', 'https://www.wlski.com/'],
  hall: ['66 滑雪 · 万龙实地攻略', 'https://66ski.com/pages/guides/wanlongguide.html'],
  lodge: ['北京旅游网 · 万龙木屋', 'https://s.visitbeijing.com.cn/index.php/attraction/118458'],
  sunshine: ['河北车网 · 快餐厅位置', 'https://www.hebcar.net/n-262/4853.html'],
  twin: ['携程 · 双龙酒店介绍', 'https://hotels.ctrip.com/hotels/4005466.html'],
  food: ['云顶 · 餐饮介绍', 'https://secretgardenresorts.com/dinning/?lang=zh-cn'],
  ridge: ['66 滑雪 · 云顶山脊攻略', 'https://66ski.com/pages/guides/yundingguide.html'],
  hotel: ['云顶 · 酒店介绍', 'https://www.secretgardenresorts.com/jdcy/?lang=zh-cn'],
  genting: ['云顶 · 场地介绍', 'https://www.secretgardenresorts.com/cp/?lang=zh-cn'],
  contact: ['云顶 · 联系我们', 'https://secretgardenresorts.com/us/?lang=zh-cn'],
  rental: ['云顶 · 雪具租赁区', 'https://secretgardenresorts.com/dashiji/160.html?lang=zh-cn'],
  school: ['云顶 · 滑雪学校与租赁', 'https://secretgardenresorts.com/huodong/136.html?lang=zh-cn'],
  transit: ['云顶 · 太子城站接驳说明', 'https://www.secretgardenresorts.com/dashiji/163.html?lang=zh-cn'],
  bus: ['云顶 · 直通车公告', 'https://secretgardenresorts.com/dashiji/206.html?lang=en'],
  link: ['崇礼区网信办 · 通滑公告存档', 'https://m.thepaper.cn/newsDetail_forward_29487411'],
  osm: ['© OpenStreetMap 贡献者', 'https://www.openstreetmap.org/copyright'],
  ski: ['OpenSkiMap · 雪道数据', 'https://openskimap.org/'],
  data: ['OpenSkiData · 数据说明', 'https://openskidata.org/'],
} as const
export type Citation = readonly [label:string,url:string]
export type Source = keyof typeof sources | Citation

// OSM object centres, WGS84. Snapshot 2026-12-16, © OpenStreetMap contributors,
// ODbL 1.0. Each anchor can be inspected on its original object page.
const anchors = {
  dragon: [115.391720,40.968387,'node/12679534559'],
  twin: [115.394550,40.970768,'way/259557731'],
  red: [115.396711,40.954077,'node/5119670350'],
  library: [115.396965,40.953701,'way/1153883030'],
  peakView: [115.398456,40.965711,'node/12679534551'],
  supplies: [115.389951,40.967780,'way/1153883045'],
  sheng: [115.398548,40.970219,'way/1032077621'],
  wlot: [115.392453,40.968725,'way/1153883040'],
  whall: [115.391934,40.968326,'node/10731342686'],
  lodge: [115.429775,40.946769,'way/468688715'],
  summit: [115.406260,40.951874,'way/1153883028'],
  south: [115.430718,40.945083,'way/1368622256'],
  world: [115.426203,40.954977,'way/468688157'],
  village: [115.432151,40.936440,'way/1035919637'],
  foot: [115.431300,40.942618,'way/1368622255'],
  ylot: [115.429137,40.948675,'way/1368622239'],
  ysouth: [115.432135,40.937954,'way/1368622269'],
} as const
export const categories = {food:'餐饮',cafe:'咖啡茶饮',hotel:'住宿',service:'服务',spot:'地标',station:'缆车站'}
type Category = keyof typeof categories
export type PlaceFilter = Category | 'all'
type Anchor = keyof typeof anchors
type Entry = [id:string,title:string,kind:Category,anchor:Anchor|null,location:string,note:string,refs:Source[]]

const wanlong: Entry[] = [
  ['cabin','万龙木屋','food','red','红花梁山顶片区','山顶木屋供应简餐与饮料。图钉指向红花梁山顶，具体入口请看现场标识。',['stay','lodge']],
  ['sunshine','阳光快餐厅','food','dragon','雪具大厅一带','可把午餐约在山脚大厅。楼层信息来自往季介绍，抵达后请再核对指引。',['stay','sunshine']],
  ['buffet','双龙食府','food','twin','双龙酒店二层','酒店介绍列有中西自助餐。餐次、住店权益与对外开放情况请向酒店确认。',['stay','twin']],
  ['coffee','万岚咖啡','cafe',null,'万龙度假区 · 位置待核','万龙自营餐饮目录收录了这家咖啡店。尚无可核实的位置，建议向雪场咨询。',['stay']],
  ['whall','万龙雪具大厅','service','dragon','龙宫酒店一带 · 一索、二索下站侧','取票前先核对订单对应雪场。大厅可咨询取票、租赁与存包，雪板过夜寄存另查寄存处。',['hall','stay']],
  ['storage','雪板寄存处','service','supplies','万龙山脚 · 大厅西侧','公开地图标注的雪板寄存建筑。可存时段、费用和容量请在现场确认。',[]],
  ['dragon','龙宫酒店','hotel','dragon','万龙主入口片区','度假区自营山景酒店，临近雪具大厅。图钉代表酒店位置。',['stay','hall']],
  ['twin','双龙酒店','hotel','twin','万龙东侧酒店区','可在这里查询团队住宿与酒店自助餐。',['stay','twin']],
  ['red','红花梁','spot','red','万龙山顶','山顶附近聚集了多条缆车的上站。可在沙盘上俯瞰万龙东、西两侧雪道。',['wanlong']],
  ['read','万龙阅读空间','spot','library','红花梁山顶片区','公开地图标注的山顶阅读空间，当前开放情况请向雪场确认。',[]],
  ['sheng','盛龙公寓','hotel','sheng','万龙东侧公寓区','度假区自营公寓，图钉标注公寓楼整体位置。',['stay']],
  ['lotw','万龙停车区','service','wlot','龙宫酒店东侧','所示位置为停车范围中心。车位与车辆通行安排以现场为准。',[]],
  ['entry','万龙停车场入口','service','whall','龙宫酒店附近','公开地图记录的停车场入口点。抵达后按现场交通标志通行。',[]],
  ['view','野雪 E 区观景台','spot','peakView','万龙东侧山坡','地图仅标注观景台位置。雪季的通行范围和开放情况请咨询度假区。',[]],
]
const genting: Entry[] = [
  ['jinhua','金花阁','food','summit','云顶山顶 · 1 索、6 索上站附近','玻璃环绕的山顶餐厅。官网介绍有牛肉拉面、简餐及果汁，实际菜单以店内为准。',['food']],
  ['lake','蓝湖餐厅','cafe','lodge','云顶大酒店三层 · 靠近缆车站','中西简餐、披萨、甜点、咖啡与茶饮。与青龙餐厅共用酒店图钉。',['food']],
  ['qinglong','青龙餐厅','food','lodge','云顶大酒店三层','酒店内的川味餐厅，官网介绍有辣子鸡等菜品。订餐前请确认当日营业。',['food']],
  ['yrental','云顶雪具租赁区','service','lodge','云顶大酒店二层','往季服务说明把雪具租赁区列在酒店二层。按订单确认取还地点与雪具范围。',['rental','school']],
  ['ylodge','云顶大酒店','hotel','lodge','云顶 1 索下站一带','酒店内有滑雪大厅和餐厅。图钉指向建筑中心，接驳上车位置需另查。',['hotel']],
  ['ysouth','云顶大酒店南翼公寓','hotel','south','主酒店南侧','南翼曾增设雪具租赁区。入住或取还设备前，请核对订单对应楼栋。',['rental']],
  ['yworld','云顶世界酒店','hotel','world','云顶 5 索下站附近','酒店名称与范围取自公开地图。具体接待与入住信息请联系运营方。',[]],
  ['yfoot','山麓酒店','hotel','foot','云顶南侧住宿区','公开地图上的酒店建筑。图标代表楼栋，不表示接待入口。',[]],
  ['ytown','太子滑雪小镇','spot','village','云顶 22 索下站附近','小镇片区中心点。住宿、接驳和入场位置请按订单与场区标识确认。',['hotel']],
  ['ylot','云顶酒店停车区','service','ylot','云顶大酒店北侧','所示位置为停车范围中心。自驾抵达前请核对当日交通安排。',[]],
  ['ylot2','太子滑雪小镇停车区','service','ysouth','22 索下站附近','停车区位置来自公开地图，是否对外开放以现场为准。',[]],
]

export interface Place {
  id: string
  title: string
  kind: Category
  side: string
  location: string
  note: string
  refs: Source[]
  position?: Vector
  roof?: Roof
  geo?: [number,number]
  osm?: string
  anchor?: string
  route?: string
  progress?: number
  /** Location in the resort's own language for external text search. */
  query?: string
  /** Explains what the pin actually locates when a venue has no exact point. */
  reference?: string
}

export interface Visit extends Pick<Place,'id'|'title'|'kind'|'location'|'note'|'query'|'refs'> {
  terminal?: [key:string,at:0|1,name:string]
  object?: [longitude:number,latitude:number,osm:string]
}

export interface Stop {
  headline: string
  lead: string
  tips: string
  items: Visit[]
  refs: Source[]
}

// Kept in the same per-resort file as the village. No global POI bundle.
export type MapPlace = [osm:string,title:string,otherNames:string,type:string,lon:number,lat:number,near:string,terminal:0|1,metres:number]
const placeTypes:Record<string,Category>={
  '餐厅':'food','快餐':'food','酒吧':'food','咖啡馆':'cafe','酒店':'hotel','旅舍':'hotel',
  '巴士站':'service','停车区':'service','票务':'service','游客中心':'service','雪具店':'service',
  '滑雪学校':'service','雪具租赁':'service','租赁':'service','公共浴场':'service',
}
export function mapPlaces(dir:Directory,field:HeightField,rows:MapPlace[]):Place[] {
  const results:Place[]=[]
  for(const [osm,title,alias,type,lon,lat,key,at,distance] of rows){
    if(!/^(node|way|relation)\/[1-9]\d*$/.test(osm)||!title||!Number.isFinite(lon)||!Number.isFinite(lat))continue
    const position=dir.local(lon,lat)
    const [x,,z]=position
    position[1]=field.at(x,z,position[1])
    const line=dir.lines.get(key)
    if(line?.level!=='lift'||!Number.isFinite(distance))continue
    const station=t(at ? '{line} 上站' : '{line} 下站',{line:line.label})
    const near=distance<10?t('不足 10 米'):t('约 {distance} 米',{distance})
    const id='map-'+osm[0]+osm.split('/')[1]
    results.push({
      id,title,side:dir.id,kind:placeTypes[type]??'spot',location:localize(type)+' · '+station,
      note:(alias?alias+(lang==='zh'||lang==='ja'?'。':'. '):'')+t('距{station}的直线距离{near}。这是图上最近的上山线站点。',{station,near}),
      reference:'图钉来自公开地图。站点和地标之间可能隔着山坡，入口及营业情况请向雪场核实。',
      refs:['osm',['Protomaps · 地图数据','https://docs.protomaps.com/basemaps/downloads']],
      route:key,osm,anchor:osm,geo:[lon,lat],position,
    })
  }
  return results
}

export function featuredPlaces(dir: Directory, field: HeightField, stop: Stop) {
  return stop.items.map(({terminal,object,...visit}) => {
    const place: Place = {...visit,side:dir.id}
    if (object) {
      const [lon,lat,osm] = object
      const p = dir.local(lon,lat)
      p[1] = field.at(p[0],p[2],p[1])
      place.anchor = place.osm = osm
      place.position = p
      place.geo = [lon,lat]
      place.reference = '图钉标注公开地图中的建筑或地标。入口和营业情况请向现场核实。'
    } else if (terminal) {
      const [index,at,label] = terminal, indexed = dir.lines.get(index)
      // Numbering may change with the next open-data release. If both the
      // name and local key move, keep the venue searchable without a pin.
      const matches = dir.lifts.filter(l => l.item.name === label)
      const line = indexed?.item.name === label ? indexed : matches.length === 1 ? matches[0] : undefined
      if (line?.level === 'lift') {
        const key = line.key
        const p = line.point(at)
        p[1] = field.at(p[0],p[2],p[1])
        place.position = p
        place.geo = dir.geographic(p)
        place.progress = at
        place.route = key
        place.anchor = 'station-'+key+'-'+at
        place.reference = t('图钉仅标注{line}{station}片区，具体入口请看现场指引。',{line:line.label,station:t(at ? '上站' : '下站')})
        place.refs = [...place.refs,'ski']
      }
    }
    return place
  })
}

export function places(dir: Directory, field: HeightField) {
  const list: Place[] = []
  for (const side of dir.sides) {
    for (const [id,title,kind,anchor,location,note,refs] of side === 'wanlong' ? wanlong : genting) {
      const place: Place = {id,title,kind,side,location,note,refs}
      if (anchor) {
        const [lon,lat,obj] = anchors[anchor]
        const p = dir.local(lon,lat)
        p[1] = field.at(p[0],p[2],p[1])
        place.position = p
        place.geo = [lon,lat]
        place.osm = obj
        place.anchor = anchor
      }
      list.push(place)
    }
  }
  const selected = dir.sides.includes('genting') ? dir.runs.filter(l => /U\s*型|坡面障碍|平行大回转|雪上技巧/.test(l.original)) : []
  for (const line of selected) {
    const position = line.point(.5)
    const title = line.item.name.split(',')[0]
    list.push({id:'arena-'+line.key, title,kind:'spot',side:line.side,route:line.key,position,
      geo:dir.geographic(position),location:'竞技场地 · 轨迹中段',note:'图钉取自场地轨迹。比赛和训练场地的开放安排请向雪场确认。',refs:['genting']})
  }
  if (!dir.sides.length) {
    for (const at of [0,1]) {
      const line = dir.runs.slice().sort((a,b) => (at ? 1 : -1)*(a.point(at)[1]-b.point(at)[1]))[0]
      if (!line) continue
      const position = line.point(at)
      list.push({id:at ? 'base' : 'top', title:at ? '雪道低点' : '雪道高点', kind:'spot',side:dir.id,
        location:line.label,note:'根据已收录的雪道端点估算，未核实游客入口及服务设施。',refs:['ski'],
        route:line.key,position,progress:at,geo:dir.geographic(position)})
    }
    for (const line of dir.lifts) for (const at of [0,1]) {
      const position = line.point(at)
      list.push({id:'station-'+line.key+'-'+at,title:line.label+' · '+(at ? '上站' : '下站'),kind:'station',
        side:line.side,position,route:line.key,anchor:'station-'+line.key+'-'+at,progress:at,geo:dir.geographic(position),
        location:line.type,note:'图钉取自上山线端点，建筑入口和排队区域以现场为准。',refs:['ski']})
    }
  }
  return list
}

export function findPlaces(list: Place[], kind: PlaceFilter, text: string, side: ResortSide|'all' = 'all') {
  const q = compact(text)
  return list.filter(p => {
    if ((kind !== 'all' && p.kind !== kind) || (side !== 'all' && p.side !== side)) return false
    if (!q) return true
    const keys = [p.title,p.note,p.query ?? '',p.location,sideName(p.side),categories[p.kind]]
    return compact(keys.join(' ')).includes(q) || (lang!=='zh' && compact(keys.map(localize).join(' ')).includes(q))
  })
}
