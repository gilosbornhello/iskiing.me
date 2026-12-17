"""Uphill infrastructure, loading areas, bubble chairs and downhill course furniture."""
import math
from meshkit import Piece, rect, DARK, INK, RED, GLASS, STEEL, STEEL_L, SNOW, OCHRE, ICE, gable


def number_sign(p,number,side,h):
    # Seven segment signs read correctly from either approach to the drive housing.
    for i,char in enumerate(number):
        x=(i-(len(number)-1)/2)*1.43*(-side)
        z=h+2.87
        segments={'1':'bc','3':'abcdg','5':'acdfg','6':'acdefg','2':'abdeg','T':'ag'}[char]
        p.box((x,side*11.43,z),(1.45,.26,2.32),INK)
        if char=='T':
            p.box((x,side*11.61,z),(.19,.09,1.76),SNOW)
            segments='a'
        for index,key in enumerate('agd'):
            if key in segments:
                p.box((x,side*11.61,z+(1-index)*.87),(1.,.12,.168),SNOW)
        for key,u,v in [('b',1,1),('c',1,-1),('e',-1,-1),('f',-1,1)]:
            if key in segments:
                p.box((x-side*u*.428,side*11.61,z+v*.43),(.163,.12,.861),SNOW)


def terminal(high,kind,number):
    p=Piece()
    width=17 if kind=='mixed' else 15.2
    # Concrete loading deck with a central support and curved drive-housing fascia.
    p.box((0,0,-3.8),(width+3,30,7.6),'A5B5C0',1.5)
    p.box((0,0,.23),(width+4,31,.46),SNOW,2.35)
    p.box((0,0,high*.49),(3.6,5.,high*.98),'8299A4',.62)
    p.box((0,0,.81),(3.85,5.3,1.04),RED,.65)
    p.box((0,0,1.82),(3.72,5.1,1.24),GLASS,.65)
    p.box((0,0,2.61),(3.97,5.27,.34),SNOW,.67)
    for side in [-1,1]:
        # Lanes, warning strip and short rows of crowd-control stanchions.
        for stripe in [2.94,7.27]:
            p.box((stripe*side,0,.49),(.14,20,.04),OCHRE)
        for y in [-9,-6,-3,0,3,6,9]:
            p.box((side*8.1,y,.90),(.11,.11,.96),RED)
            if y<9: p.box((side*8.1,y+1.5,1.251),(.054,3,.061),RED)
            p.box((side*6.94,y,.49),(.34,.12,.04),DARK)
    p.loft([rect(0,0,width-1.7,21.4,high-.55,4.2),rect(0,0,width,23.,high+.5,4.82),
            rect(0,0,width+.08,23.08,high+1.56,4.85),rect(0,0,width-.62,22.68,high+4.4,4.6),
            rect(0,0,width-2.,21.,high+5.23,4.3),rect(0,0,width-3.1,19.75,high+5.88,4.3)],
           [DARK, 'FF492A' if kind=='mixed' else 'FF6833',GLASS,'E73928' if kind=='mixed' else '244459',SNOW])
    for side in [-1,1]:
        for j in range(5):
            y=(j-2)*2.83
            p.tube((side*width*.5,y,high+1.49),(side*(width-.58)*.5,y,high+4.4),.11,STEEL,5)
        number_sign(p,number,side,high)
    p.box((width*.76,3,2.74),(6.,8.5,6.7),'9D6548',.33)
    p.box((width*.76,3,4.42),(6.2,8.65,1.47),GLASS,.25)
    gable(p,(width*.76,3,6.09),7.36,9.2,2.66,SNOW,DARK)
    return p


def pylon(h):
    p=Piece()
    p.box((0,0,-.88),(3.,3.2,3.39),STEEL_L,.35)
    p.tube((0,0,.3),(0,0,h+.34),.89,'495B66',8,.51)
    p.tube((0,0,.19),(0,0,3.1),.97,RED,8,.92)
    p.box((0,0,h+.49),(12.72,1.12,.68),'344B56')
    for side in [-1,1]:
        p.tube((0,0,h-2.4),(side*4.6,0,h+.65),.203,STEEL,5)
        p.box((side*5.2,0,h+.07),(.55,3.74,.50),DARK)
        for j in [-1.22,0,1.22]:
            p.tube((side*5.2-.32,j,h+.22),(side*5.2+.32,j,h+.22),.395,INK,7)
        p.box((side*5.2,0,h+.78),(.81,3.85,.14),ICE)
    return p


def carriers(scene,collection):
    for lift in scene['lifts']:
        p=Piece()
        towers=lift['towers']
        for i,(x,y,z,h,a) in enumerate(towers):
            if i in [0,len(towers)-1]:
                part=terminal(h,lift['type'],lift['id'])
            else:
                part=pylon(h)
            p.add(part,(x,y,z),a-math.pi/2)
        # Both strands and the end turns share the exact animated haul-rope curve.
        p.line(lift['loop'],.068,'243541',5)
        p.bake('Ropeway_'+lift['id'],collection)
    for k,pts in enumerate(scene['carpets']):
        platform=Piece()
        for i,(a,b) in enumerate(zip(pts,pts[1:])):
            piece=Piece()
            dist=math.hypot(b[1]-a[1],b[0]-a[0])
            piece.box((0,0,.48),(dist+.1,3.3,.61),STEEL)
            for side in [-1,1]:
                piece.box((0,side*1.58,1.19),(dist+.1,.21,.98),RED if i%4==0 else GLASS)
                piece.box((0,side*1.58,1.68),(dist+.11,.27,.16),SNOW)
            if k==0:
                for side in [-1,1]:
                    piece.tube((0,side*1.5,1.4),(0,side*1.43,3.75),.134,GLASS)
                piece.box((0,0,3.94),(dist+.16,3.66,.42),ICE)
            platform.add(piece,tuple((x+y)/2 for x,y in zip(a,b)),math.atan2(b[1]-a[1],b[0]-a[0]))
        platform.bake('Carpet_'+str(k+1),collection)


def windbreak(p,wall):
    for i,(a,b) in enumerate(zip(wall,wall[1:])):
        x,y,z=a
        X,Y,Z=b
        width=math.hypot(X-x,Y-y)
        angle=math.atan2(Y-y,X-x)
        q=Piece()
        h=3.75 if len(wall)>50 else 2.85
        # Each section follows its own slope to keep a continuous snow parapet.
        def cross(l,e):
            return [(-width*.5,-l,z+e),(width*.5,-l,Z+e),(width*.5,l,Z+e),(-width*.5,l,z+e)]
        q.loft([cross(1.16,-2.2),cross(.83,h-.67),cross(.97,h-.57),cross(.93,h),cross(.85,h+.09)],
               ['D6E9F5','96C5DF','EFF8FF',SNOW])
        for side in [-1,1]:
            q.tube((-width*.5,.934*side,z+h-.34),(width*.5,.934*side,Z+h-.34),.055,'86B8CC',4)
        mid=(z+Z)*.5
        if (i-4)%22==0:
            # A square, stepped watchtower with small snow embrasures.
            q.loft([rect(0,0,5.2,4.3,mid-2,.28),rect(0,0,4.93,3.9,mid+h+1.48,.12),
                    rect(0,0,5.3,4.22,mid+h+1.64,.19),rect(0,0,5.36,4.25,mid+h+2.05,.17)],
                   ['D9EBF5','9AC6DA',SNOW])
            for side in [-1,1]:
                for k in range(3):
                    q.box(((k-1)*1.42,side*1.99,mid+h+.77),(.63,.082,.8),'7FA5C0',.068)
                    q.box(((k-1)*1.74,side*1.65,mid+h+2.43),(1.02,.89,.84),SNOW,.04)
                q.box((side*2.12,0,mid+h+2.43),(.88,.98,.84),SNOW,.04)
        else:
            q.box((0,0,mid+h+.432),(1.26,1.69,.958),SNOW,.063)
        p.add(q,((x+X)*.5,(y+Y)*.5,0),angle)


# A small monoline alphabet for the labels on the physical posts.
CODES={
    '1':'031410 0020', '2':'0304142322020020', '3':'04242000 1222',
    '5':'240402222000', '6':'240400202202', '8':'0020240400 0222',
    'A':'0003142320 0222','B':'000414232202 12212000','C':'24040020',
    'D':'00041423211000','E':'24040020 0222','F':'000424 0222',
    'G':'240400202212','K':'0004 240220','L':'040020','O':'0020240400',
    'P':'0004242202','Z':'04240020',
}


def label(p,code):
    for i,c in enumerate(code):
        for stroke in CODES.get(c,'').split():
            vertices=[(.445*((len(code)-1)/2-i)-.145*(int(x)-1),.137,2.53+.157*(int(z)-2))
                      for x,z in zip(stroke[::2],stroke[1::2])]
            for a,b in zip(vertices,vertices[1:]):
                p.tube(a,b,.046,SNOW,4)


def courses(scene,collection):
    p=Piece()
    for wall in scene['events']['walls']:
        windbreak(p,wall)
    for rail in scene['events']['rails']:
        kind,pts=rail['type'],rail['p']
        if kind=='paint':
            p.line(pts,.115,'1479CD',5)
            continue
        for i,(a,b) in enumerate(zip(pts,pts[1:])):
            x,y,z=a
            X,Y,Z=b
            if kind=='fence':
                if i%2==0:
                    p.tube((x,y,z-.36),(x,y,z+1.57),.094,'376596',4)
                col='EE5239' if i%7 in (0,1) else '1581DC'
                p.tube((x,y,z+1.21),(X,Y,Z+1.21),.105,col,4)
                p.tube((x,y,z+.32),(X,Y,Z+.32),.068,col,4)
                if i%7 in (0,1,2,3):
                    p.poly([(x,y,z+.31),(X,Y,Z+.31),(X,Y,Z+1.196),(x,y,z+1.196)],col)
            else:
                p.tube((x,y,z),(x,y,z+1),.083,STEEL,5)
                p.tube((x,y,z+1),(X,Y,Z+1),.15 if kind=='bar' else .44,RED,6)
    for x,y,z,angle,side in scene['events']['gates']:
        g=Piece()
        color=RED if side==1 else '0375ED'
        g.tube((0,0,-.55),(0,0,2.36),.082,color)
        g.tube((1.65,0,-.47),(1.65,0,.85),.063,color)
        g.poly([(0,0,.38),(1.65,0,.38),(1.65,0,.8),(0,0,2.14)],color)
        p.add(g,(x,y,z),angle)
    for x,y,z,angle,side in scene['events']['pennants']:
        g=Piece()
        col='0685D7' if side>0 else RED
        g.tube((0,0,-.44),(0,0,2.05),.075,col,6)
        g.tube((0,0,1.94),(0,0,2.09),.078,SNOW,6)
        g.tube((1.65,0,-.42),(1.65,0,.71),.064,col,6)
        g.poly([(0,0,.35),(1.65,0,.35),(1.65,0,.66),(0,0,1.79)],col)
        g.poly([(.06,.012,.83),(.92,.012,.83),(.06,.012,1.42)],SNOW)
        g.poly([(.06,-.012,.83),(.06,-.012,1.42),(.92,-.012,.83)],SNOW)
        p.add(g,(x,y,z),angle)
    for x,y,z in scene['events']['socks']:
        # Four tapered wind socks beside the aerial stadium.
        p.tube((x,y,z-.66),(x,y,z+5.36),.064,STEEL,6)
        p.tube((x,y,z+.05),(x,y,z+1.14),.185,RED,6)
        for k in range(5):
            a=k*.385
            b=a+.385
            p.tube((x+.64*a,y-.76*a,z+5.23-.19*a),(x+.64*b,y-.76*b,z+5.23-.19*b),
                   .259-.031*k,RED if k%2==0 else SNOW,9,.228-.031*k)
    for j in scene['events']['jumps']:
        if j['route']=='AE': continue
        pos=j['pos']
        w=j['width']
        g=Piece()
        g.box((0,0,.028),(w*1.88,.52,.036),'268DEF')
        for side in [-1,1]:
            g.tube((side*w,0,-.31),(side*w,0,1.53),.112,RED,6)
            g.box((side*w,0,1.08),(.265,.24,.55),SNOW)
        p.add(g,pos,j['angle'])
    p.bake('Venue_Park',collection)
    p=Piece()
    for x,y,z,yaw,level,signed,code in scene['posts']:
        col={'easy':'13B96A','intermediate':'167FFC','advanced':'172536'}[level]
        pole=Piece()
        pole.tube((0,0,-.38),(0,0,3.0),.103,DARK,5)
        pole.tube((0,0,.14),(0,0,1.2),.135,RED,5)
        if signed:
            pole.box((0,0,2.53),(2.65,.19,1.19),SNOW,.07)
            pole.box((0,0,2.53),(2.43,.25,.97),col,.06)
            label(pole,code)
            pole.box((.09,-.137,2.53),(1.43,.021,.152),SNOW)
            pole.tube((-.42,-.14,2.81),(-.79,-.14,2.53),.075,SNOW,4)
            pole.tube((-.42,-.14,2.25),(-.79,-.14,2.53),.075,SNOW,4)
        else:
            pole.tube((0,0,1.89),(0,0,3.12),.147,col,6)
        p.add(pole,(x,y,z),yaw)
    p.bake('Wayfinding',collection)
    p=Piece()
    lamp=Piece()
    lamp.tube((0,0,-.64),(0,0,11.03),.183,STEEL,7,.099)
    lamp.tube((0,0,.14),(0,0,2.21),.259,RED,6)
    lamp.tube((0,0,9.12),(2.06,0,11.12),.064,DARK,4)
    lamp.tube((0,0,11.03),(2.29,0,11.03),.098,DARK,5)
    lamp.box((2.1,0,11.07),(.96,1.54,.34),STEEL)
    lamp.box((2.1,0,10.89),(.91,1.49,.112),'FFE093')
    for light in scene['lamps']:
        p.add(lamp,light['base'],light['angle'])
    p.bake('Venue_Floodlights',collection)
