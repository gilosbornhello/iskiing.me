import { Joint, Pattern, type Ring, type XYZ, midnight, boot, webbing, panel, cuff, pearl, steel, white, visor } from './pattern'

const arc=(radius:number,depth:number,t:number,y:number,z=0):XYZ=>[radius*Math.sin(t),y,z-depth*Math.cos(t)]

/** Low-profile helmet with a separate tinted wraparound shield, vents,
 * recessed ears, chin guard and a woven strap over the shell. */
export function helmet(p:Pattern) {
  p.joint=Joint.Head
  p.oval([0,.095,-.008],[.113,.123,.131],boot,18,11)
  p.rings([[-.081,.080,.078,.038],[.005,.091,.096,.028],[.082,.097,.112,.012]],webbing)
  p.rings([[.021,.081,.092,-.023],[.061,.107,.114,-.024],[.094,.116,.127,-.026],
    [.127,.119,.125,-.027],[.151,.115,.117,-.022]],midnight)
  for (let i=-1;i<=1;i++) p.seam([[i*.016-.009,.072,-.148],[i*.016+.009,.088,-.152]],.0028,cuff)
  const rows:Ring[]=[
    [.109,.124,.142,.013],[.13,.141,.16,.012],[.181,.148,.17,.01],[.217,.147,.173,.009],
    [.25,.139,.162,.014],[.275,.126,.148,.016],[.301,.102,.119,.019],[.321,.073,.084,.019],
    [.331,.038,.048,.019],[.334,0,0,.019],
  ]
  p.rings(rows,(_u,_v,_x,j)=>j<=1?panel:j===2?pearl:white,28)
  p.rings([[.142,.147,.171,.01],[.147,.151,.174,.011],[.179,.152,.175,.011],[.182,.149,.172,.01]],
    (_u,_v,_i,j)=>j===0||j===3?cuff:midnight,32)
  for (const side of [-1,1]) {
    p.oval([side*.115,.092,.024],[.031,.067,.06],webbing,12,7,.74)
    p.oval([side*.14,.092,.024],[.01,.043,.041],panel,12,5,.68)
    p.oval([side*.151,.163,.024],[.006,.022,.034],steel,10,6,.4)
    p.oval([side*.154,.163,.024],[.006,.016,.027],midnight,10,6,.36)
    p.seam([[side*.152,.152,.048],[side*.151,.174,.031],[side*.15,.152,.015]],.003,white)
    // An upper vent, a second rear vent and a side intake.
    p.seam([[side*.04,.302,-.085],[side*.042,.32,-.054],[side*.042,.329,-.018]],.006,webbing)
    p.seam([[side*.042,.326,.063],[side*.043,.312,.106],[side*.041,.291,.145]],.006,webbing)
    p.seam([[side*.127,.257,-.054],[side*.136,.249,-.021],[side*.142,.24,.012]],.005,panel)
  }
  p.seam([[-.104,.206,-.122],[-.061,.205,-.162],[0,.207,-.177],[.061,.205,-.162],[.104,.206,-.122]],.012,pearl)
  p.seam([[-.099,.197,-.121],[-.06,.197,-.163],[0,.199,-.178],[.06,.197,-.163],[.099,.197,-.121]],.006,boot)
  const shield=(t:number,v:number,gap:number):XYZ=>{
    const base=.098+Math.abs(t)**3*.015+.017*Math.exp(-t*t*28)
    const h=(.203-.014*t*t)-base
    return arc(.148+gap,.176+.014*Math.sin(v*Math.PI)+gap,1.21*t,base+v*h,-.019)
  }
  p.surface(32,8,(u,v)=>shield((u-.5)*2.12,(v-.5)*1.17+.5,0),midnight)
  p.surface(32,8,(u,v)=>shield((u-.5)*2,v,.004),visor)
  p.seam([[-.04,.221,.176],[0,.221,.183],[.04,.221,.176]],.004,-1)
  p.oval([0,.159,.187],[.018,.036,.007],white,10,6,.52)
}

/** The promotional rider's hair is attached below the rear goggle strap.
 * Taper the two swept locks to fine points in the same skinned mesh. */
export function ponytail(p:Pattern){
  p.joint=Joint.Ponytail
  p.oval([0,0,.025],[.032,.035,.04],0x351d19,10,7)
  p.oval([0,.002,.046],[.034,.036,.013],-1,10,5)
  for(let layer=0;layer<2;layer++){
    p.surface(11,15,(u,v)=>{
      const a=u*2*Math.PI, t=v*Math.PI
      const w=(.028+.026*Math.sin(1.65*t+.12))*(1-v**2)+.001
      const x=(layer?-.014:.014)+.016*Math.sin(2*t)+Math.sin(a)*w*.76
      const y=(layer?-.013:.009)+.038*Math.sin(2.35*t)-.098*v+.02*v*layer+Math.cos(a)*w
      return [x,y,.042+v*(layer?.322:.385)]
    },(_u,_v,i)=>[0x271617,0x41211d,0x522f20,0x331a18,0x632f19,0x42221b,0x271617][i%7],true)
  }
  p.seam([[.014,.009,.05],[.045,.055,.14],[.029,.022,.23],[.018,-.059,.31],[.011,-.043,.411]],.003,0x814526,5)
}

// Sew the small italic initial onto the curved front and back panels.
function patch(p:Pattern,front:boolean){
  const point=(x:number,y:number):XYZ=>{
    const u=x*(front?-.00097:.00182),v=y*(front?.00092:.00169)
    return front?[.096+u,1.186-v,-.231+.30*u+.22*v+2*u*u]:
      [u,1.017-v,.13+.36*v-1.58*u*u]
  }
  const a=point(-5,23),b=point(11,23),c=point(0,56),d=point(-16,56)
  p.triangle(a,c,b,white)
  p.triangle(a,d,c,white)
  const r=front?.008:.015
  p.oval(point(7,10),[r,r,r*.54],midnight,10,5)
}

/** Body panels, fold lines, collar and cuff guards. */
export function jacket(p:Pattern) {
  p.joint=Joint.Torso
  const rows:Ring[]=[
    [.653,.167,.162,.086],[.667,.19,.179,.084],[.682,.21,.187,.08],
    [.723,.214,.192,.077],[.749,.207,.184,.074],[.774,.211,.187,.072],
    [.815,.203,.177,.056],[.84,.202,.175,.041],[.875,.192,.164,.027],
    [.9,.189,.16,.015],[.93,.178,.15,-.002],[.97,.182,.148,-.012],
    [1.028,.194,.158,-.034],[1.09,.209,.162,-.051],[1.151,.224,.165,-.063],
    [1.186,.228,.163,-.077],[1.221,.215,.157,-.085],[1.255,.171,.141,-.091],
    [1.279,.133,.121,-.103],[1.289,.103,.109,-.105],
  ]
  p.rings(rows,(u,_v,_i,j)=>{
    if (j<2) return boot
    const side=Math.abs(Math.sin(2*Math.PI*u))
    if (side>.94 && j>=4 && j<15) return -.43
    if (j===5 || j===8 || j===10 || j===17) return -.77
    return -1
  },26,.84)
  const zip=rows.map(([y,,rz,z=0]):XYZ=>[0,y,z-rz-.003])
  p.seam(zip,.011,boot,8)
  p.seam(zip.map(([x,y,z])=>[x+.003,y,z-.009]),.0027,cuff,5)
  for (const s of [-1,1]) {
    p.seam([[s*.133,.818,-.079],[s*.145,.883,-.097],[s*.154,.939,-.109],
      [s*.148,.984,-.121]],.007,midnight)
    p.seam([[s*.146,.962,-.114],[s*.151,.927,-.115]],.0038,pearl)
    p.seam([[s*.022,1.082,-.214],[s*.089,1.071,-.2],[s*.15,1.047,-.167],
      [s*.19,1.018,-.111]],.005,-.49)
    p.seam([[s*.062,1.255,-.231],[s*.133,1.249,-.2],[s*.197,1.216,-.155]],.007,white)
    p.oval([s*.202,1.163,-.076],[.094,.1,.109],-1,12,8)
  }
  p.seam([[-.137,1.137,-.21],[-.059,1.134,-.228]],.006,midnight)
  p.seam([[-.069,1.133,-.235],[-.061,1.1,-.233]],.004,pearl)
  patch(p,true)
  // Contrast back yoke.
  p.seam([[-.165,1.058,.064],[-.115,1.045,.103],[0,1.03,.127],[.115,1.045,.103],
    [.165,1.058,.064]],.008,-.55)
  patch(p,false)
  // Collapsed hood behind the collar, then the raised inner gaiter.
  p.oval([0,1.168,.062],[.176,.105,.081],-.79,20,9,.77)
  p.oval([0,1.219,.031],[.156,.076,.094],-.92,20,8,.79)
  p.rings([[1.229,.111,.122,-.087],[1.274,.133,.139,-.09],[1.303,.139,.14,-.098],
    [1.314,.136,.138,-.102],[1.301,.101,.092,-.102]],(_u,_v,_i,j)=>j>2?boot:-.72,20)
  p.seam([[0,1.292,-.243],[.004,1.244,-.244]],.006,pearl)
  p.seam([[0,1.259,-.244],[.006,1.233,-.241]],.004,midnight)
}

export function trousers(p:Pattern) {
  p.joint=Joint.Belt
  p.oval([0,.716,.063],[.145,.102,.096],webbing,18,9,.78)
  for (let i=0;i<2;i++) {
    const s=2*i-1
    p.joint=Joint.ThighL+i
    p.rings([[0,.063,.088],[.065,.076,.092],[.16,.088,.103],[.46,.1,.111],[.61,.098,.104],
      [.68,.096,.109],[.75,.094,.106],[.78,.099,.112],[.87,.099,.104],[1,.091,.089]],
      (_u,_v,_i,j)=>j===7?boot:webbing,16,.87)
    p.oval([s*.095,.38,-.003],[.018,.19,.077],panel,10,6,.55)
    p.seam([[s*.111,.29,-.045],[s*.116,.29,0],[s*.114,.29,.045]],.008,midnight)
    p.oval([0,1,0],[.095,.224,.096],webbing,14,8)
    p.joint=Joint.ShinL+i
    p.rings([[0,.093,.096],[.115,.091,.101],[.19,.098,.104],[.23,.092,.099],[.44,.087,.094],
      [.59,.093,.095],[.63,.087,.089],[.735,.089,.099],[.78,.094,.097],[.84,.088,.091],[.9,.087,.091]],
      (_u,_v,_i,j)=>j>8?midnight:j===3||j===6?boot:webbing,16,.88)
    p.rings([[.72,.093,.101],[.75,.094,.101]],-.85,16,.88)
    p.seam([[s*.086,.416,.006],[s*.091,.582,.007],[s*.094,.776,.006]],.004,cuff)
  }
}

export function sleeves(p:Pattern,board:boolean) {
  for (let i=0;i<2;i++) {
    const s=2*i-1
    p.joint=Joint.ArmL+i
    p.rings([[0,.094,.101],[.19,.106,.111],[.34,.1,.102],[.49,.095,.096],
      [.55,.098,.101],[.64,.089,.093],[.88,.083,.085],[1,.084,.085]],(_u,_v,_i,j)=>j===4?-.68:-1,16)
    p.oval([0,.97,0],[.087,.25,.087],-.93,14,8)
    p.rings([[.24,.108,.11],[.31,.104,.105]],pearl)
    if (!i) {
      p.oval([-.09,.52,.002],[.016,.137,.056],boot,9,5,.45)
      p.seam([[-.108,.47,-.032],[-.11,.47,.026]],.005,pearl)
    }
    p.joint=Joint.SleeveL+i
    p.rings([[0,.085,.084],[.14,.091,.089],[.3,.082,.083],[.364,.085,.087],[.54,.078,.079],
      [.69,.077,.078],[.698,.077,.079],[.74,.076,.078],[.748,.075,.076],[.85,.071,.071],[.9,.073,.074],[.96,.064,.065]],
      (_u,_v,_i,j)=>j>=8?webbing:j>=6?white:j===3?-.7:-1,16,.9)
    p.rings([[.855,.074,.074],[.91,.076,.076]],midnight,14)
    p.seam([[s*.067,.81,-.022],[s*.079,.86,0],[s*.07,.93,.011]],.009,cuff)
    p.joint=Joint.HandL+i
    p.oval([0,.005,0],[.059,.079,.064],boot,14,9,.74)
    p.oval([s*.036,.018,0],[.03,.056,.056],webbing,12,7,.66)
    p.oval([-s*.047,.015,-.032],[.028,.048,.031],midnight,10,6)
    for (let j=0;j<3;j++) {
      const z=-.031+.028*j
      p.seam([[s*.008,.079,z],[s*.042,.066,z],[s*.056,.045,z]],.004,midnight)
    }
    p.seam([[s*.061,.015,-.022],[s*.065,.028,0],[s*.063,.015,.022]],.004,pearl)
    if (board) continue
    p.joint=Joint.PoleL+i
    p.rings([[-.084,0,0],[-.074,.024,.024],[-.061,.024,.024],[.063,.022,.022],
      [.092,.016,.016],[.102,.01,.01],[.36,.011,.011],[.81,.008,.008],[1,.006,.006]],
      (_u,_v,_i,j)=>j<5?midnight:j===5?-.86:j===8?cuff:steel,9)
    p.rings([[.893,.014,.014],[.919,.049,.049],[.924,.05,.05],[.924,.012,.012]],boot,12)
    p.rings([[.15,.012,.012],[.26,.012,.012]],-.87,8)
  }
}
