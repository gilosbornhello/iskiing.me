import { isLift, itemLevel, levels } from '../data/resorts'
import { cameras } from './lens'
import { segmentPanel } from './segments'
import { lessons, techniques, type TechniqueName } from './technique'
import { gearNames, medalNames, modes, suitColours, suitNames, trickNames, trickScores, type Action } from './types'
import { art, button, clock, safe, shareUrl, short, target, titleOf, type Display, type SymbolName } from './ui'

const selected=(yes:boolean)=>' aria-pressed="'+yes+'"'
function tile(action:string,value:string,glyph:SymbolName,label:string,desc:string,active:boolean,kbd='') {
  return `<button type="button" class="rd-choice" data-do="${action}" data-value="${safe(value)}"${selected(active)}>
    ${art(glyph,22)}<span><b>${safe(label)}</b><small>${safe(desc)}</small></span>${active?art('check',17):kbd?'<kbd>'+kbd+'</kbd>':''}
    </button>`
}

function result(display:Display) {
  const s=display.session, r=s.saved??s.result()
  const race=s.mode==='race'
  const completed=race?medalNames[r.medal]:s.lift?'到达上站':r.complete?'滑完全程':'抵达终点'
  const headline=race?r.gates+' / 8 门':s.lift?titleOf(s.item):short(r.distance)
  const body=race?[
    [r.score+' 分','成绩'],[r.combo+' 门','最长连击'],[r.duration.toFixed(2)+' s','用时'],
    [Math.round(r.maxSpeed)+' km/h','最高速度'],[String(r.tricks),'完成动作'],[String(r.falls),'摔倒'],
  ]:[
    [clock(r.duration),'用时'],[Math.round(r.maxSpeed)+' km/h','最高速度'],[Math.round(r.drop)+' m','落差'],
    [r.score+' 分','动作得分'],[String(r.tricks),'完成动作'],[String(r.falls),'摔倒'],
  ]
  const choices=s.guide.net.exits(s.guide.key).filter(e=>Math.abs(s.guide.distance(e))<45.1)
  const recommended=s.guide.net.next(s.guide.key)
  const onward=s.onward?tile('onward','','up','沿当前雪道继续',
    '从这里出发 · 余下 '+short(s.guide.length*(1-s.guide.position)),false):''
  const next=race?'':onward+choices.sort((a,b)=>Number(b===recommended)-Number(a===recommended)).slice(0,4).map(e=>{
    const item=s.guide.net.items.get(e.to)!
    const name=titleOf(item)
    return tile('continue',s.guide.value(e),isLift(item)?'cable':'skier',name,
      (isLift(item)?(item.flight?'模拟飞行':item.surface?'地面上山':'乘缆车'):levels[item.level].title+' · 继续下滑')+(e.gap>6?' · 换乘 '+Math.round(e.gap)+' m':''),false)
  }).join('')
  const best=display.echo.beaten?'<strong class="rd-record">'+art('ghost',18)+' 本机新纪录</strong>':''
  const recap=s.history.length>1?'<p class="rd-copy">本次联滑 '+s.history.length+' 段 · 累计滑行 '+
    short(s.history.reduce((n,item)=>n+item.distance,0))+'</p>':''
  return `
    <div class="rd-result" data-medal="${r.medal}">
      <span>${art(race&&r.medal!=='none'?'medal':s.lift?'cable':'flag',44)}</span>
      <div><small>${safe(completed)}</small><strong>${safe(headline)}</strong></div>${best}
    </div>
    ${!s.lift?'<div class="rd-stats">'+body.map(([value,label])=>'<div><b>'+value+'</b><small>'+label+'</small></div>').join('')+'</div>':''}
    ${recap}
    ${race?`<button type="button" data-do="review" class="rd-review">
      <span>${s.skier?.race?.laps??1} 圈 · ${Math.round(r.distance)} m · 4 门铜 · 6 银 · 8 金</span>
      <b>逐门复盘${art('right',15)}</b>
      </button>`:''}
    <div class="rd-cta">
      ${button('restart','重新开始','reset','再来一趟','','rd-primary')}
      ${display.replay.available?button('replay','回放最后六秒','replay','看回放'):''}
    </div>
    ${next?'<h3>下一程</h3><div class="rd-picks">'+next+'</div>':''}
    <div class="rd-cta">
      <a href="${safe(target('passport',s,''))}">${art('medal')}我的护照</a>
      <a href="${safe(target('mountain',s))}">${art('mountain')}返回雪场</a>
    </div>`
}

/** Split data belongs to this finish only. A review or replay never emits
 * a second run and does not enlarge the stored passport history. */
function review(display:Display) {
  const {skier:s}=display.session
  if (!s?.race) return ''
  const {gates}=s.race
  const centres=gates.filter(g=>g.split?.centre).length
  const summary=`<div class="rd-sum"><b>门心 ${centres} / 8</b>
    <span>过门 ${s.race.points} 分 · 动作 ${s.style} 分 · 摔倒${s.falls?'扣 '+40*s.falls+' 分':' 0 次'}</span></div>`
  const rows=gates.map((gate,i)=>{
    const m=gate.split
    if (!m) return ''
    const kind=m.centre?'centre':gate.mark
    const label=m.centre?'门心':gate.mark==='hit'?'通过':'漏门'
    const error=Math.abs(m.offset)
    const side=error<.05?'正中':(m.offset<0?'左 ':'右 ')+error.toFixed(1)+' m'
    const mark=Math.min(99,Math.max(1,50+22*m.offset/gate.half))
    const watch=display.replay.available && m.time>=s.clock-display.replay.length+.035
    return `<tr data-gate="${kind}">
      <th scope="row"><b>${i+1}</b><span>${label}</span></th>
      <td>${m.time.toFixed(2)}</td><td>${Math.round(m.speed*3.6)}</td>
      <td><div class="rd-error"><i aria-hidden="true" style="--pos:${mark}%"></i>${side}</div></td>
      <td>${m.points}</td><td>${watch?button('watch-gate','回放第 '+(i+1)+' 门','play','',String(i)):''}</td>
    </tr>`
  }).join('')
  return summary+`<table class="rd-splits" aria-label="八门成绩">
    <thead><tr><th>旗门</th><th>时刻 s</th><th>km/h</th><th>偏离门心</th><th>分</th><th>回放</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="rd-note">左右以滑行方向为准。最近 6 秒内的旗门可以回放。</p>
    <div class="rd-cta">${button('close','返回成绩','return','返回成绩')}${button('restart','重新开始','reset','再来一趟','','rd-primary')}</div>`
}

function weather(display:Display) {
  const choices=[['day','sun','日间'],['sunset','sunset','日落'],['night','moon','夜场']] as const
  return `<h3>光线与天气</h3><div class="rd-row">
    ${choices.map(([v,i,n])=>'<button data-do="time" data-value="'+v+'"'+selected(display.day===v)+'>'+art(i,16)+n+'</button>').join('')}
    <button data-do="snow"${selected(display.snow)}>${art('snow',16)}飘雪</button>
    </div>`
}

function pause(display:Display) {
  const {session:s}=display
  const mode=s.mode==='race'?'自由滑':'旗门挑战'
  return `
    <p class="rd-copy">${safe(titleOf(s.item))} · ${short(s.distance)} · ${clock(s.time)}</p>
    <div class="rd-cta">
      ${button('resume','继续滑行','play','继续','','rd-primary')}
      ${button('restart','回到起点','reset','重新开始')}
    </div>
    <div class="rd-grid">
      ${button('gear','调整装备','suit','雪板与雪服')}
      ${button('cameras','选择镜头','cam','切换镜头')}
      ${button('trick','选择动作','spark','动作技巧')}
      ${button('mode','切换模式','flag',mode)}
      ${display.replay.available?button('replay','回看最近六秒','replay','即时回放'):button('help','操作说明','game','操作说明')}
      ${button('sound',display.sound.enabled?'关闭声音':'开启声音',display.sound.enabled?'audio':'mute',display.sound.enabled?'关闭声音':'开启声音')}
      ${button('trail','选道和分享起点','paths','路线与分享')}
      ${button('clean','进入无界面模式','scan','隐藏界面')}
      <button data-do="arrows"${selected(display.arrows)}>${art('arrows')}雪面引导</button>
      ${s.mode==='race'?'<button data-do="ghost"'+selected(display.echo.enabled)+'>'+art('ghost')+'最佳影子</button>':
        '<button data-do="cruise"'+selected(s.options.cruise)+'>'+art('compass')+'自动巡航</button>'}
    </div>
    ${weather(display)}
    <div class="rd-foot">${button('help','查看玩法','help','玩法')}
      <a href="${safe(target('passport',s,''))}">${art('medal',16)}护照</a>
      <a href="${safe(target('mountain',s))}">${art('mountain',16)}退出滑行</a>
    </div>`
}

function equipment(display:Display) {
  const {gear,suit}=display.session.options
  return `
    <h3>雪板</h3>
    <div class="rd-picks">
      ${tile('equip','board','board',gearNames.board,'横向站姿，压刃转弯',gear==='board','B')}
      ${tile('equip','skis','skis',gearNames.skis,'双杖平行，响应灵敏',gear==='skis','B')}
    </div>
    <h3>雪服</h3>
    <div class="rd-colours">
      ${suitColours.map((hex,i)=>`<button data-do="suit" data-value="${hex}" aria-label="${suitNames[i]}" title="${suitNames[i]}"${selected(suit===hex)}>
        <i style="background-color:${hex}"></i></button>`).join('')}
    </div>
    <label class="rd-colour">自选颜色 <input type="color" aria-label="自选雪服颜色" value="${safe(suit)}"></label>
    <div class="rd-cta">${button('resume','确认装备','check','确认','','rd-primary')}</div>`
}

function trail(display:Display) {
  const {session:s}=display
  const g=s.guide
  const route=titleOf(s.item)
  const exits=s.mode==='race'?'':g.available().map(e=>{
    const item=g.net.items.get(e.to)!
    const tilt=e.turn<-.1?'左转':e.turn>.1?'右转':'直行'
    const what=isLift(item)?'搭乘':tilt
    const desc=short(g.distance(e))+' 后'+what+' · '+levels[itemLevel(item)].title
    return tile('choose',g.value(e),isLift(item)?'cable':e.turn<-.1?'nw':e.turn>.1?'ne':'up',
      titleOf(item),desc,g.pending===e)
  }).join('')
  const plan=g.plan.map((leg,i)=>'<li'+(i===g.index?' aria-current="step"':'')+'>'+
    safe(titleOf(g.net.items.get(leg.key)!))+' · '+short((leg.end-leg.start)*g.net.length(leg.key))+'</li>').join('')
  return `
    <p class="rd-copy">${safe(route)} · 剩余 ${short(s.left)}</p>
    ${plan?'<h3>计划联滑</h3><ol class="rd-plan">'+plan+'</ol>':''}
    ${exits?`<h3>预选下一段</h3><div class="rd-picks">
      ${tile('stay','','up','沿当前线路','不在前方岔口转向',!g.pending)}
      ${exits}</div>`:''}
    <div class="rd-cta">${button('segments','选择线路和沿途起点（R）','paths','另选起点')}</div>
    <div class="rd-cta">
      <a href="${safe(target('mountain',s)+'&planner=1')}">${art('map')}规划联滑</a>
      ${button('share','复制当前起点链接','link','分享起点')}
    </div>
    <div id="rd-share" hidden>
      <label>用浏览器打开起点链接即可从这里出发
        <input readonly aria-label="起点链接" value="${safe(shareUrl(display))}"></label>
    </div>
    <span class="rd-note">滑行使用模拟地形与线路，不能用于实地导航。</span>`
}

function lessonsMenu(display:Display,demo:boolean) {
  const {options,skier,mode}=display.session
  if (!skier || mode==='race') return ''
  const tabs=`<div class="rd-tabs">
    <button data-do="trick"${selected(!demo)}>空中动作</button>
    <button data-do="lessons"${selected(demo)}>滑行示范</button>
  </div>`
  if (!demo) return tabs
  if (skier.pipe) return tabs+`<p class="rd-copy">从弧底入壁，离沿后转体、抓板或空翻。手动转向即可接管。</p>
    <div class="rd-cta">${button('learn','观看半管示范','play','连续上壁','','rd-primary')}</div>`
  const cards=(Object.keys(lessons) as TechniqueName[]).map(skill=>{
    const spec=techniques[skill]
    const path=Array.from({length:41},(_,i)=>{
      const x=18+Math.sin(i/40*Math.PI*117/spec.period)*(7+spec.span)
      return (i?'L':'M')+x.toFixed(2)+' '+(3+i)
    }).join('')
    const current=skill===options.skill
    return `<button type="button" data-do="learn" data-value="${skill}" class="rd-choice"${selected(current)}>
      <svg width="36" height="46" viewBox="0 0 36 46" aria-hidden="true" fill="none">
        <path d="M18 4V43" stroke="currentColor" stroke-dasharray="1 4" opacity=".4" />
        <path d="${path}" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" />
        <circle cx="18" cy="3" r="2.8" fill="#ff945d" />
      </svg>
      <span><b>${spec.title}</b><small>${lessons[skill]}</small></span>${art(current?'check':'play',15)}
    </button>`
  }).join('')
  return tabs+`<p class="rd-copy">点选后，滑手换上对应雪板，在当前雪道${display.arrows?'沿蓝线':''}示范。转向、加速或刹车即可接手练习。</p>
    <div class="rd-picks rd-lessons">${cards}</div>
    <div class="rd-cta">${button('learn','取消技巧，恢复普通巡航','compass','普通巡航')}
      ${options.skill?button('leave-lesson','结束练习','close','结束练习'):''}</div>`
}

function tricks(display:Display) {
  const options:Action[]=['auto','grab','spin','flip']
  const hints={auto:'转向时转体，加速时后空翻，直滑时抓板',grab:'收膝俯身，伸手触板',spin:'起跳时转向，决定旋转方向',flip:'起跳前加速，留出落地空间'}
  const keys={auto:'Space',grab:'G',spin:'X',flip:'F'}
  return lessonsMenu(display,false)+`<p class="rd-copy">选好动作，再点腾空。平稳落地得分，短距离连续原地跳不重复计分。</p>
    <div class="rd-picks">${options.map(k=>tile('select-trick',k,k==='auto'?'spark':k,
      trickNames[k]+(k==='auto'?'':' · '+trickScores[k]+' 分'),hints[k],display.trick===k,keys[k])).join('')}</div>
    <div class="rd-cta">${button('resume','确认动作','check','确认','','rd-primary')}</div>`
}

function help() {
  const lines=[
    ['起步与转向','拖动左侧摇杆或雪面，左右转向、上推加速、下拉刹车。电脑用方向键或 W A S D。'],
    ['刹车与避让','按住刹车可以停住。接近雪友或护网要转向避让。摔倒会扣 40 分，随后自动起身。'],
    ['腾空','点腾空或按空格。直滑时抓板，转向时转体，加速时后空翻。也可按 G、X、F 直接做动作。'],
    ['跳台与 U 型场地','经过跳台会自动起飞。云顶 U 型场地内加速持续转向可沿壁腾空，离沿前选动作。开启巡航可观看连续六次上壁示范。'],
    ['穿旗门','沿 500 米赛段穿过 8 道旗门。让上方白点移进两条门线，门框亮蓝即对准。极短雪场采用 4 圈、每圈 2 门的短道赛。过 4、6、8 门依次获得铜、银、金牌。穿过门心、连续过门和高速过门可加分。'],
    ['联滑与换道','点左上路线或按 J 查看岔路，Q、E 预选左右分支，也可在岔口持续转向。P 开关巡航，R 选段出发。进站可换乘，L 切换上山倍速。'],
    ['装备与镜头','B 切换单双板，T 选动作，C 切镜，V 看机位，数字 1 至 7 直接选择。双指缩放，右键拖动可环视。'],
    ['暂停与回放','Esc 暂停，Z 回看最近 6 秒，M 切换玩法，H 隐藏界面。轻点雪面或按 H 恢复。'],
  ]
  return '<div class="rd-help">'+lines.map(([k,v])=>'<h3>'+k+'</h3><p>'+v+'</p>').join('')+'</div>'
}

const headings:Record<string,string>={pause:'滑行暂停',gear:'雪板与雪服',cameras:'选择镜头',trail:'路线与分享',
  trick:'动作技巧',lessons:'动作技巧',help:'滑行指南',result:'本趟成绩',review:'逐门复盘',mode:'切换玩法',segments:'选择滑行起点'}
export function menuHtml(display:Display) {
  const {session:s,menu}=display
  const resultPanel=menu==='result'
  let content=''
  switch (menu) {
    case 'pause':content=pause(display);break
    case 'gear':content=equipment(display);break
    case 'trail':content=trail(display);break
    case 'segments':content=segmentPanel(display);break
    case 'result':content=result(display);break
    case 'review':content=review(display);break
    case 'trick':content=tricks(display);break
    case 'lessons':content=lessonsMenu(display,true);break
    case 'help':content=help();break
    case 'cameras':
      content='<div class="rd-picks">'+cameras.map(([,label,desc],i)=>tile('camera',String(i),i===1?'eye':i===6?'orbit':'cam',
        label,desc,display.lens.number===i,String(i+1))).join('')+'</div>';break
    case 'mode':
      content='<p class="rd-copy">切换后从新一趟的起点开始。</p><div class="rd-picks">'+
        tile('change','play','skier','自由滑','自由转向换道，换乘后衔接下一段',s.mode==='play')+
        tile('change','race','flag','旗门挑战','500 米、8 道门，极短雪场改为短赛制',s.mode==='race')+'</div>';break
  }
  return `<div class="rd-panel">
    <div class="rd-panel-head">
      <div><small>iskiing.me · ${modes[s.mode]}</small><h2 id="rd-heading">${headings[menu]??''}</h2></div>
      ${button(resultPanel?'back':'close',resultPanel?'返回雪场':'关闭','close')}
    </div>
    <div class="rd-panel-body">${content}</div>
    </div>`
}
