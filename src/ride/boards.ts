import { Joint, Pattern, type Ring, type XYZ, midnight, boot, webbing, cuff, ice, pearl, steel, white } from './pattern'

export function bootCentre(board:boolean,side:number):XYZ {
  return board?[.027,.041,side*.265]:[side*.158,.044,-side*.055]
}

export function bootAngle(board:boolean,side:number) {
  return board?Math.PI*.5+side*.209:side*.018
}

/** Freeride board and two staggered directional skis. A steel sidewall
 * separates the printed topsheet from the running surface. */
export function deck(p:Pattern,board:boolean) {
  p.joint=Joint.Deck
  const cuts=[-1,-.993,-.98,-.956,-.92,-.865,-.82,-.805,-.801,-.767,-.764,-.723,-.719,
    -.56,-.42,-.28,-.19,0,.19,.28,.42,.56,.67,.675,.71,.715,.76,.765,.83,.87,.91,.945,.972,.989,1]
  const n=cuts.length-1
  for (const side of board?[0]:[-1,1]) {
    const width=board?.135:.057
    const x0=side*.158,z0=-side*.055
    const at=(f:number,x:number,y:number):XYZ=>{
      const w=Math.abs(f)
      const curl=board?.685:f>0?.749:.84
      const lip=(board?.095:f>0?.124:.026)*Math.max(0,(w-curl)/(1-curl))**2.1
      const rail=Math.pow(w,1.9)*(board?.03:.017)
      const nose=Math.sqrt(1-Math.min(.992,Math.max(0,(w-(board?.84:.92))/(board?.16:.08))**2))
      return [x0+(width+rail)*x*nose,.009+y+lip,z0-f*(board?.76:.89)]
    }
    const top=board?.021:.026
    const design=(f:number,x:number,base:boolean)=>{
      if (base) {
        if (Math.abs(x)>.93) return steel
        if (f<-.76 || f>.765) return -.72
        if (f<-.72 || f>.71) return pearl
        return midnight
      }
      if (Math.abs(x)>.94) return midnight
      if (f<-.801 || f>.76) return -1.18
      if (f<-.767 || f>.715) return midnight
      if (f<-.723 || f>.67) return white
      if (f>-.2 && f<.19) return board?webbing:-1
      return board?boot:Math.abs(x)<.45?-.9:cuff
    }
    for (const base of [false,true]) {
      p.surface(12,n,(u,_v,_i,j)=>at(cuts[j],(2*u-1)*(base?1:-1),base?0:top),
        (u,_v,_i,j)=>design(cuts[j],2*u-1,base))
    }
    for (const rail of [-1,1]) {
      p.surface(3,n,(u,_v,_i,j)=>at(cuts[j],rail,top*u),u=>u<.45?steel:midnight)
    }
    for (const end of [-1,1]) p.surface(1,1,(u,v)=>at(end,2*u-1,v*top),midnight)
    const ridge=(a:number,b:number,x:number,width:number,c:number,y:number)=>{
      const left=at(a,x-width,y),right=at(a,x+width,y),summit=at(b,x,y)
      p.triangle(left,summit,right,c)
    }
    // Mountain mark, foil edge stripe and a second motif on the base.
    ridge(.47,.648,-.24,.53,pearl,top+.001)
    ridge(.47,.584,.24,.49,ice,top+.0012)
    ridge(.47,.537,-.24,.215,midnight,top+.0015)
    ridge(-.4,.46,-.24,.54,-1.27,-.0006)
    ridge(-.4,.20,.33,.50,pearl,-.0009)
    ridge(-.4,-.08,-.24,.24,midnight,-.0012)
    if (!board) {
      for (const end of [-1,1]) {
        p.oval([x0,.053,z0+end*.156],[.049,.022,.033],webbing,10,5,.37)
        p.oval([x0,.067,z0+end*.16],[.039,.016,.023],steel,10,4,.39)
      }
      p.seam([[x0,.058,z0+.159],[x0,.075,z0+.205],[x0,.073,z0+.223]],.013,midnight)
    }
  }
}

export function boots(p:Pattern,board:boolean) {
  for (let i=0;i<2;i++) {
    p.joint=Joint.BootL+i
    const sole:Ring[]=[
      [0,.061,.143,-.021],[.022,.066,.148,-.021],[.034,.066,.146,-.021],
      [.063,.064,.144,-.021],[.087,.062,.127,-.006],[.108,.061,.098,.008],
      [.146,.063,.078,.018],[.17,.066,.077,.018],[.206,.068,.079,.016],
      [.222,.075,.083,.016],[.246,.069,.083,.015],[.258,.061,.077,.014],
    ]
    p.rings(sole,(_u,_v,_x,j)=>j<2?midnight:j===2?steel:j===11?cuff:boot,14,.61)
    p.rings([[.202,.072,.083,.016],[.215,.076,.085,.016],[.224,.077,.086,.016]],-.92,16,.65)
    p.rings([[.185,.071,.084,.016],[.202,.074,.085,.016]],webbing,12,.65)
    for (const [y,z,w] of [[.088,-.101,.053],[.123,-.07,.059],[.17,-.054,.062],[.216,-.06,.069]]) {
      p.seam([[-w,y,z+.043],[-w*.66,y+.006,z-.006],[0,y+.006,z-.014],
        [w*.82,y+.006,z-.006],[w,y,z+.032]],.008,board?steel:pearl)
      p.oval([w*(i?1:-1),y+.006,z+.017],[.014,.012,.022],steel,7,4,.46)
    }
    if (board) {
      p.rings([[.037,.059,.033,.11],[.074,.084,.032,.11],[.176,.079,.027,.119],[.22,.072,.02,.12],
        [.254,.05,.014,.112]],webbing,12,.64)
      for (const [y,z] of [[.085,-.119],[.143,-.063]]) {
        p.seam([[-.075,.05,z+.085],[-.065,y,z+.015],[0,y+.015,z-.016],[.066,y,z+.015],
          [.078,.054,z+.085]],.017,midnight)
        p.seam([[-.049,y+.01,z+.001],[.003,y+.029,z-.02],[.042,y+.015,z-.004]],.007,-1.1)
      }
    }
  }
}
