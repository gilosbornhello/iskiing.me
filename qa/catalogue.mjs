/** Regenerate the review tables from the shipped data alone, even on a web-only checkout. */
import {readFile,writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'

const path='public/resorts/yunding/'
const atlas=JSON.parse(await readFile(path+'atlas.json','utf8'))
const survey=JSON.parse(await readFile(path+'survey.json','utf8'))
const grades={easy:'初级',intermediate:'中级',advanced:'高级',park:'竞技'}
const status={survey:'公开线形',estimated:'推定走向',shared:'含共用段',partial:'仅连接段',event:'赛时布局复原',practice:'无编号练习坡'}
const table='https://www.chonglihuaxue.com/info.asp?id=239'
const events={HP:19020142,SS:19020092,AE:19020056,MO:19020050,SX:19020062,SBX:19020790,PGS:19020670}
const reference=r=>r.level==='park'?'https://www.olympedia.org/results/'+events[r.id]:r.source==='practice'?'':table
const osm=id=>'https://www.openstreetmap.org/way/'+id
const optional=n=>n==null?'':n

async function save(name,rows){
  const line=row=>row.map(x=>{
    const cell=String(x)
    assert(!/^(=|@|\+)/.test(cell))
    return /[",\r\n]/.test(cell)?'"'+cell.replaceAll('"','""')+'"':cell
  }).join(',')
  for(const row of rows)assert.equal(row.length,rows[0].length)
  await writeFile('docs/'+name+'.csv','\ufeff'+rows.map(line).join('\r\n')+'\r\n')
  console.log(name,rows.length-1)
}

const runs=[['编号或模型代号','名称','类别','资料长度(m)','模型坡面长度(m)','长度差(m)','模型起点海拔(m)','模型终点海拔(m)','模型落差(m)','参考宽度(m)','参考坡度(度)','几何依据','核对提示','说明','参数来源','OpenStreetMap 线形或锚点','关联线形','署名']]
for(const r of atlas.routes){
  const difference=r.length?r.modelLength-r.length:''
  const flag=r.source==='estimated'?'待核线形':r.source==='partial'?'非全程':r.source==='practice'?'不计入编号道':
    r.level==='park'?'赛事参考与游览范围分列':Math.abs(difference)>.20*r.length?'核对起终点与统计范围':''
  for(const id of r.osm)assert(survey.ways[id])
  runs.push([r.id,r.name,grades[r.level],optional(r.length),r.modelLength,difference,r.top,r.bottom,r.top-r.bottom,
    optional(r.width),optional(r.angle),status[r.source],flag,r.note,reference(r),...Array.from({length:2},(_,k)=>r.osm[k]?osm(r.osm[k]):''),survey.credit])
}
assert.equal(runs.length,41)
await save('雪道核对',runs)
const lifts=[['编号或模型代号','名称','类型','座位数','吊具数','资料长度(m)','上行模型弧长(m)','资料落差(m)','索线模型站间落差(m)','模型速度(m每秒)','核对提示','长度与落差来源','吊具数量与座位来源','OpenStreetMap 线形','署名']]
for(const l of atlas.lifts){
  const up=l.loop.slice(0,l.upSamples)
  const len=up.slice(1).reduce((s,v,i)=>s+Math.hypot(...v.map((x,k)=>x-up[i][k])),0)
  lifts.push([l.id,l.name,{mixed:'吊箱与吊椅混合',bubble:'防风罩吊椅',chair:'开放式吊椅'}[l.type],l.seats,l.count,
    optional(l.length),len.toFixed(2),optional(l.drop),(up.at(-1)[1]-up[0][1]).toFixed(2),l.cabinSpeed,
    l.id==='T'?'训练线，座位及吊具数为场景设定':l.id==='1'?'按参数表配置 41 个吊箱与 41 把吊椅':'索线弧垂、站台及间距为场景设定',
    l.source==='resort'?'https://www.secretgardenresorts.com/cp/?lang=zh-cn':l.source==='table'?table:'',l.id==='T'?'':table,osm(l.osm),survey.credit])
}
await save('索道核对',lifts)
