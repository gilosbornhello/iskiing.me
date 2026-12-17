"""Small articulated figures, ski equipment and moving carriers, forward along local +Y."""
import math
from meshkit import (Piece, rect, circle, SNOW, ICE, STEEL, STEEL_L, DARK, INK, GLASS, OCHRE, RED, tint)

PALETTES=[
    ('FF4937','162F4D','F8FAFF','FFE17B'),
    ('FFD02F','223B63','1E447A','3EE1FC'),
    ('1478EC','F78938','FF4A39','FFBE57'),
    ('24C8AE','2B3547','F8F2E9','55CBF9'),
    ('FA547D','67254F','231B38','81F7F1'),
    ('F47B17','273465','233455','91E6FD'),
]


def blade(p,x,y,w,d,z,color):
    # Curved tip, dark base and a bright top sheet, with a separate tail.
    edges=[(-.50,.28,.034),(-.44,.50,.01),(.15,.43,.01),(.39,.52,.02),(.47,.46,.076),(.50,.14,.134)]
    for i,((a,aw,az),(b,bw,bz)) in enumerate(zip(edges,edges[1:])):
        strip=[(x-w*aw,y+a*d,z+az),(x+w*aw,y+a*d,z+az),
               (x+w*bw,y+b*d,z+bz),(x-w*bw,y+b*d,z+bz)]
        p.loft([strip,[(u,v,t+.027) for u,v,t in strip]],INK)
        p.poly([(u,v,t+.028) for u,v,t in strip],color if i!=3 else SNOW)


def snowboard(jacket):
    """A twin-tip, measured along +Y. Each end has its own upturn and graphics."""
    p=Piece()
    steps=[(0,.134,.010),(.28,.14,.010),(.42,.148,.010),(.50,.15,.012),
           (.555,.152,.017),(.60,.154,.024),(.645,.152,.036),
           (.704,.132,.065),(.744,.089,.09),(.76,.044,.104)]
    # The topsheet has a dark belt and contrasting chevrons behind each tip.
    for end in (-1,1):
        half=Piece()
        for i,((a,aw,az),(b,bw,bz)) in enumerate(zip(steps,steps[1:])):
            strip=[(-aw,a,az),(aw,a,az),(bw,b,bz),(-bw,b,bz)]
            half.loft([strip,[(u,v,t+.024) for u,v,t in strip]],INK)
            tone=(DARK,jacket,DARK,SNOW,DARK,jacket,jacket,jacket,DARK)[i]
            half.poly([(u*.96,v,t+.025) for u,v,t in strip],tone)
        p.add(half,yaw=math.pi if end<0 else 0)
    return p


def board_leg(p,side,jacket,pants,helmet):
    # The feet straddle the longitudinal axis with a 54 cm stance and
    # opposing toe angles. Flex both knees towards the toe edge.
    boot=Piece()
    yaw=math.pi/2-math.radians(18 if side>0 else -9)
    boot.box((0,0,.063),(.148,.284,.053),STEEL,.028)
    boot.box((0,0,.108),(.144,.304,.051),INK,.032)
    boot.box((0,.008,.166),(.14,.29,.109),DARK,.04)
    boot.box((0,-.124,.179),(.147,.032,.21),helmet,.014)
    boot.box((0,.079,.22),(.147,.037,.026),jacket,.009)
    boot.tube((0,-.037,.15),(0,-.006,.325),.083,INK,8,.094)
    boot.tube((0,-.018,.232),(0,-.011,.268),.095,jacket,8)
    p.add(boot,(0,.27*side,0),yaw=yaw)
    knee=(-.143,.265*side+.014,.497)
    hip=(.061,.118*side-.034,.807)
    p.tube((.009,.27*side,.279),knee,.096,pants,8,.111)
    p.oval(knee,(.115,.116,.119),pants,8,4)
    p.tube(knee,hip,.112,pants,8,.137)


def figure(index,board=False,aerial=False):
    jacket,pants,helmet,lens=PALETTES[index]
    lower,upper=Piece(),Piece()
    if board:
        lower.add(snowboard(jacket))
    for side in [-1,1]:
        if board:
            board_leg(lower,side,jacket,pants,helmet)
            continue
        x=side*.158
        y=.055*side
        blade(lower,x,y,.108,1.78,0,jacket)
        lower.box((x,y,.09),(.147,.345,.085),STEEL,.03)
        lower.box((x,y+.052,.156),(.148,.305,.14),INK,.026)
        lower.tube((x,y,.14),(x,y+.044,.31),.094,helmet,7,.09)
        lower.tube((x,y+.03,.226),(x,y+.04,.26),.10,jacket,7)
        knee=(x*1.23,y*.86+.165,.515)
        hip=(side*.107,-.087,.811)
        lower.tube((x,y+.035,.28),knee,.10,pants,8,.114)
        lower.oval(knee,(.113,.121,.117),pants,7,3)
        lower.tube(knee,hip,.112,pants,8,.138)
    if board: lower.oval((.051,-.039,.80),(.162,.236,.133),pants,10,4)
    else: lower.oval((0,-.071,.80),(.24,.162,.133),pants,10,4)
    # Torso pivots around the pelvis, so carving does not slide the edges of the skis.
    upper.loft([circle(0,-.08,.217,.166,.77,9),circle(0,-.067,.224,.176,.845,9),
                circle(0,-.026,.203,.148,.936,9),circle(0,.11,.252,.175,1.211,9),
                circle(0,.115,.172,.14,1.262,9)], [tint(jacket,.75),jacket,jacket,helmet])
    upper.tube((0,.105,1.19),(0,.159,1.361),.145,INK,9,.13)
    upper.oval((0,.083,1.249),(.164,.173,.088),jacket,9,3)
    # Helmet, wraparound goggles, chin and strap.
    start=len(upper.v)
    upper.oval((0,.182,1.418),(.151,.155,.17),DARK,10,5)
    upper.oval((0,.167,1.477),(.166,.19,.161),helmet,10,5)
    upper.oval((0,.29,1.445),(.159,.087,.091),INK,10,4)
    upper.oval((0,.308,1.45),(.149,.081,.065),lens,10,4)
    upper.tube((-.092,.372,1.469),(-.012,.391,1.484),.009,SNOW,4)
    upper.oval((0,.246,1.535),(.16,.152,.035),helmet,10,3)
    if board:
        # Head looks down the run over the leading shoulder.
        c,s=math.cos(-.93),math.sin(-.93)
        upper.v[start:]=[(c*x-s*(y-.153),.153+s*x+c*(y-.153),z) for x,y,z in upper.v[start:]]
    upper.tube((0,.185,.855),(0,.265,1.209),.012,INK,5)
    upper.box((0,-.187,1.118),(.204,.063,.095),SNOW,.01)
    for side in [-1,1]:
        sh=(.207*side,.10,1.175)
        el=(.308*side,.035+side*.055,1.002)
        wrist=(.403*side,.294+side*.062,.93)
        if aerial:
            el=(.36*side,.065,1.135)
            wrist=(.517*side,.178,1.19)
        if board:
            el=(.388*side,.03,1.088+side*.03)
            wrist=(.58*side,.13,1.02+side*.085)
        upper.oval(sh,(.103,.132,.116),jacket,7,4)
        upper.tube(sh,el,.114,jacket,8,.085)
        upper.oval(el,(.088,.098,.093),jacket,7,3)
        upper.tube(el,wrist,.093,jacket,8,.072)
        upper.oval(wrist,(.078,.082,.086),INK,8,3)
        if not (board or aerial):
            point=(side*.478,-.622+side*.054,.039)
            grip=(side*.388,wrist[1]+.085,1.015)
            upper.tube(point,grip,.0135,STEEL,5)
            upper.tube(wrist,grip,.027,INK,6)
            upper.tube((point[0],point[1]+.06,.095),(point[0],point[1]+.07,.11),.056,INK,6)
    return lower,upper


def hanger(p,seat=False):
    p.box((0,0,-.022),(.18,.52,.136),DARK,.035)
    p.tube((0,-.18,-.08),(0,-.21,-.28),.069,STEEL,6)
    p.line([(0,-.21,-.28),(.255,-.25,-.58),(.255,-.14,-.88),
            (0,-.06,-1.15 if seat else -.957)],.065,DARK,7,True)


def gondola():
    p=Piece()
    hanger(p)
    p.box((0,0,-1.02),(.94,.61,.133),STEEL,.1)
    p.loft([rect(0,0,1.88,1.52,-3.16,.36),rect(0,0,2.19,1.75,-3.01,.38),
            rect(0,0,2.384,1.924,-2.48,.36),rect(0,0,2.395,1.933,-2.402,.36),
            rect(0,0,2.33,1.891,-1.44,.315),rect(0,0,2.176,1.70,-1.19,.34),
            rect(0,0,2.19,1.732,-1.13,.34),rect(0,0,1.84,1.43,-1.073,.28)],
           [DARK,'F9412C',SNOW,['163951','366985','1D485F','0A2D47','214C62','467088','123145','1D415B'],
            'E83225',RED,'FFF5DB'])
    for side in [-1,1]:
        for x in [-.80,-.03,.80]:
            p.tube((x,.969*side,-2.43),(x*.94,.948*side,-1.428),.035,INK,5)
        for y in [-.56,.56,0.]:
            p.tube((1.2*side,y,-2.43),(1.167*side,y*.96,-1.43),.032,INK,5)
        p.box((side*1.187,0,-2.796),(.04,.052,.778),DARK)
        p.box((0,side*.983,-2.689),(.516,.04,.17),'FFF4D8',.019)
        p.box((0,side*.938,-1.36),(1.58,.081,.077),INK)
        p.tube((-0.75,side*.97,-1.68),(-.26,side*.965,-1.5),.024,'81BDCD',4)
        for index in [-1,1]:
            p.box((1.214*side,index*.32,-2.73),(.152,.34,.346),DARK,.04)
    return p


def chair(seats=4,hood=True,passengers=True,viewer=False):
    p=Piece()
    hanger(p,True)
    width=seats*.502+.18
    p.tube((-width/2.,0,-1.18),(width/2.,0,-1.18),.062,STEEL,7)
    p.box((0,-.156,-2.366),(width,.54,.12),DARK,.04)
    p.box((0,-.385,-2.032),(width,.095,.588),GLASS,.02)
    for side in [-1,1]:
        x=side*width/2
        p.line([(x,0,-1.18),(x,-.37,-1.62),(x,-.406,-2.37),(x,.21,-2.37)],.049,DARK,6,True)
        p.tube((x,-.36,-2.0),(x,.35,-2.02),.038,STEEL,6)
    if viewer:
        # Small radius in the foreground, plus individual rubber pads and
        # metal collars. The distant silhouette uses a coarser single tube.
        p.tube((-width/2.,.36,-2.015),(width/2.,.36,-2.015),.019,'778BA1',14)
        for j in range(seats):
            x=(j-(seats-1)*.5)*.5
            p.tube((x-.194,.36,-2.015),(x+.194,.36,-2.015),.027,'1E354C',16)
            for sign in [-1,1]:
                p.tube((x+sign*.182,.36,-2.015),(x+sign*.196,.36,-2.015),.0285,DARK,12)
                p.tube((x+sign*.194,.36,-2.015),(x+sign*.200,.36,-2.015),.029,STEEL_L,14)
                p.tube((x+sign*.16,.36,-2.015),(x+sign*.17,.36,-2.015),.0275,'E35537',14)
        p.add(chair_passenger(),((1-(seats-1)*.5)*.5,0,0))
    else:
        p.tube((-width/2.,.36,-2.015),(width/2.,.36,-2.015),.049,INK,6)
    if hood:
        profile=[(-.524,-2.186),(-.595,-1.712),(-.522,-1.445),(-.22,-1.236),(.20,-1.21),(.438,-1.41)]
        for i,(a,b) in enumerate(zip(profile,profile[1:])):
            col=['162C45','1F5475','337B9B','6CABC1','2E6989'][i]
            p.poly([(-width*.52,*a),(width*.52,*a),(width*.52,*b),(-width*.52,*b)],col)
        for side in [-1,1]:
            p.line([(side*width*.52,*a) for a in profile],.038,INK,5)
    if passengers:
        for j in range(seats):
            if j==1 and seats>=4: continue
            x=(j-(seats-1)*.5)*.5
            color=PALETTES[(j+seats)%len(PALETTES)][0]
            p.tube((x,-.118,-2.31),(x,-.041,-1.78),.191,color,7,.157)
            p.oval((x,.022,-1.638),(.157,.165,.162),SNOW if j%2 else DARK,7,3)
            p.box((x,.16,-1.62),(.22,.10,.079),GLASS,.02)
            for side in [-1,1]:
                dx=x+.1*side
                p.line([(dx,-.081,-2.24),(dx,.303,-2.26),(dx,.412,-2.81)],.089,INK,5)
                p.box((dx,.51,-2.83),(.095,1.556,.043),RED if j%2 else OCHRE)
    return p


def cabin_inside():
    """Passenger view. The glazing in the distant prototype is opaque, so a
    second shell opens real windows at eye level. Both use the top clamp as
    the origin. Inward faces are visible in the two-sided vertex material.
    """
    p=Piece()
    def ring(w,d,z,r=.30):
        return rect(0,0,w,d,z,r)
    floor=ring(1.88,1.52,-3.085,.24)
    p.poly(floor,'304358')
    p.loft([floor,ring(2.14,1.66,-2.96),ring(2.299,1.843,-2.53),ring(2.30,1.855,-2.471),
            ring(2.305,1.845,-2.442),ring(2.3,1.838,-2.421),ring(2.28,1.813,-2.405)],
           ['2F4456','B9CDD6','E24230','D43227',STEEL,DARK],False)
    bottom=ring(2.28,1.813,-2.405)
    ceiling=ring(2.163,1.72,-1.425,.27)
    p.loft([ceiling,ring(2.17,1.74,-1.394,.275),ring(2.23,1.78,-1.345),
            ring(2.077,1.633,-1.207),ring(1.75,1.325,-1.155)],
           [INK,STEEL,'D03931','CBD7D7'],False)
    p.poly(ring(1.75,1.325,-1.155),'E3EBEB')
    for a,b in zip(bottom,ceiling):
        p.tube(a,b,.039,DARK,7)
    for loop in (bottom,ceiling):
        p.line(loop+[loop[0]],.022,INK,6,True)
    for side in (-1,1):
        # Window seals, handles and narrow seals in the side doors.
        y=.916*side
        p.tube((-.03,y,-2.424),(-.029,.874*side,-1.405),.014,'294256',6)
        p.tube((side*1.145,0,-2.419),(side*1.09,0,-1.395),.025,DARK,6)
        p.line([(-.79,y,-2.56),(-.74,.787*side,-2.518),
                (.74,.787*side,-2.518),(.79,y,-2.56)],.022,STEEL,8,True)
        p.tube((-.57,.787*side,-2.518),(.57,.787*side,-2.518),.024,'3B515E',9)
        # A narrow metal reveal under the roof, with two small reading lights.
        p.box((0,.842*side,-1.37),(1.53,.041,.044),DARK,.009)
        for x in [-.63,.63]:
            p.box((x,.814*side,-1.37),(.142,.018,.027),'FFE7AF',.006)
        for x in [-.708,-.434,.41,.699]:
            p.tube((x,.915*side,-2.495),(x,.928*side,-2.495),.0065,STEEL_L,7)
        # Two opposite benches with six separate seat pads.
        p.box((.855*side,0,-2.786),(.353,1.06,.44),STEEL,.027)
        for j in range(3):
            v=(j-1)*.328
            p.box((.821*side,v,-2.557),(.432,.314,.097),DARK,.044)
            p.box((1.044*side,v,-2.375),(.079,.314,.385),'334E66',.033)
            p.box((.631*side,v,-2.566),(.052,.258,.018),'DF4738',.007)
    for x in range(-6,7):
        p.box((x*.084,0,-3.08),(.009,1.31,.01),STEEL)
    return p


def chair_passenger():
    """Lower body in the vacant seat of the chair, relative to its clamp."""
    p=Piece()
    for sign in [-1,1]:
        x=sign*.098
        p.line([(x,-.081,-2.24),(x,.303,-2.26),(x,.404,-2.729)],.091,DARK,8,True)
        p.box((x,.449,-2.749),(.121,.274,.134),'E74A25',.022)
        p.box((x,.425,-2.818),(.109,.26,.037),INK,.012)
        p.box((x,.501,-2.846),(.096,1.50,.041),OCHRE,.026)
        p.box((x,1.098,-2.822),(.089,.063,.01),INK)
        p.line([(x,1.22,-2.844),(x,1.29,-2.819),(x,1.307,-2.786)],.037,OCHRE,6,True)
        # Gloves on the rail. Separate cuffs, palms and a thumb on each side.
        u=sign*.145
        p.tube((u*1.34,.056,-2.095),(u,.248,-2.02),.077,'E75236',10,.062)
        p.tube((u,.241,-2.02),(u,.275,-2.007),.063,'293749',10,.05)
        p.tube((u,.267,-2.014),(u,.297,-2.006),.049,'30435A',10,.048)
        p.oval((u,.335,-1.99),(.048,.065,.044),'263D55',12,5)
        p.oval((u,.384,-1.994),(.046,.024,.037),'1B3046',12,5)
        p.oval((u-sign*.043,.335,-2.015),(.019,.043,.021),'303B51',10,5)
        p.box((u,.327,-1.949),(.063,.013,.006),'6A7C89',.004)
    return p
