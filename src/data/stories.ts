import { programmes } from './programmes.generated'
import type { CircuitLeg } from './resorts'

/** Local tracks are references into the versioned on-disk ski area, not shared
 * layouts. Each playlist chooses the opening ridge, the order and the last light. */
export type MountainStory = {
  name:string; english:string; region:string; title:string
  paths:string[]; lifts:string[]; yaw:number; slope:number; cycle?:CircuitLeg[]
}
function story(name:string,english:string,region:string,title:string,paths:string,lifts:string,yaw:number,slope:number):MountainStory{
  return {name,english,region,title,paths:paths.split(' '),lifts:lifts.split(' '),yaw,slope}
}
export const stories:Record<string,MountainStory>={
  genting:story('密苑云顶','Genting Resort','河北 · 崇礼','沿向日葵下山，从 22 索回看整条山梁',
    '8C 6A 1A 8D 6C 22D 1E 1C','Y1 Y22 Y6',.2,.30),
  wanlong:story('万龙','Wanlong','河北 · 崇礼','从长龙道绕下山脊，转入金龙道',
    '01 07 03 06 19 27 26 29','W7 W6 W8',1.85,.22),
  xueruyi:story('雪如意','Xue Ruyi','河北 · 崇礼','沿 A1 长弯掠过雪坡，换乘 G3',
    'R01 R02 R04 R05 R07 R06 R08 R03','1 2 3',.32,.26),
  thaiwoo:story('太舞','Thaiwoo','河北 · 崇礼','在萨尔萨和华尔兹之间换一个节奏',
    'R01 R02 R04 R03 R05 R06 R07 R08','1 4 2',.42,.32),
  fulong:story('富龙','Fulong','河北 · 崇礼','从 B2 转到 C3，山脚看暮色沿坡铺开',
    'R01 R04 R02 R03 R06 R05 R08 R07','1 2 3',-.37,.19),
  songhua:story('松花湖','Lake Songhua','吉林 · 吉林市','循 A1 的长弧下行，再从 G 区回看山顶',
    'R01 R04 D4 R03 R06 D2 A7 D1','1 2 4',-.12,.29),
  beidahu:story('北大湖','Beidahu','吉林 · 吉林市','从追风大道到青云大道，穿过南楼山的长坡',
    'R01 R02 R03 R04 R06 R05 R08 R07','1 3 2',.41,.34),
  changbaishan:story('长白山国际度假区','Changbaishan','吉林 · 白山','乘帅索看山谷，沿统帅道折返',
    'R01 R03 G1 R04 G2 M1 F1 F2','1 2 3',-.35,.26),
  hemu:story('禾木 · 吉克普林','Jikepulin · Hemu','新疆 · 阿勒泰','掠过吉克普林道，在野卡峡道看山谷展开',
    'E1 W1 E2 R03 R04 W6 W19 W19-2','1 2 3',.11,.21),
  koktokay:story('可可托海','Koktokay','新疆 · 阿勒泰','从宝石大道的上段一路看向低处的山谷',
    'R01 R05 R06 R04 R05 R01 R06 R05','1 2 3',-.41,.37),
  w1101207107:story('青格里狼山','Qinggeli · Langshan','新疆 · 阿勒泰','沿一号道俯冲，从 A 区索道回望山脊',
    'R01 R02 R03 R01 R02 R03 R02 R01','1 2 1',-.27,.23),
  jiangjunshan:story('将军山','Jiangjunshan','新疆 · 阿勒泰','从银光大道转场到金光大道，再望向云海大道',
    'R01 R02 R03 R04 R06 R05 R07 R08','1 3 2',.16,.3),
  yabuli:story('亚布力阳光','Yabuli Sun Mountain','黑龙江 · 尚志','A 索上山，沿 Happy Ave 和 Snow Ribbon 跟滑',
    'R01 R02 R03 R04 R05 R07 R08 R01','1 2 1',.34,.29),
  chongli:story('万龙 × 密苑云顶','Wanlong × Genting','河北 · 崇礼','从向日葵穿过联滑口，到万龙看长龙道',
    '8C 6A YW 01 07 19 WY 1A','Y1 W7 Y22',1.23,.28)
}

// Pair the upper station with a nearby start and the finish with the lower
// station. The first camera cut in a show can be on an entirely different peak.
export const circuits:Record<string, [downhill:string, uphill:string]>={
  genting:['6A','Y6'], wanlong:['26','W5'], xueruyi:['R01','1'],
  thaiwoo:['R02','1'], fulong:['R01','3'], songhua:['R01','1'],
  beidahu:['R02','4'], changbaishan:['R01','1'], hemu:['W19','5'],
  koktokay:['R20','5'], w1101207107:['R01','1'], jiangjunshan:['R01','1'],
  yabuli:['R03','2'], chongli:['26','W5']
}
for (const [id,[name,english,region,title,paths,lifts,yaw,slope,cycle]] of Object.entries(programmes)){
  stories[id]={...story(name,english,region,title,paths,lifts,yaw,slope),cycle}
  const descent=cycle.find(([key])=>!key.startsWith('L'))!
  circuits[id]=[descent[0],cycle[0][0].slice(1)]
}
