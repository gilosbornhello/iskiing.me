import type { Citation, Stop } from '../places'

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
