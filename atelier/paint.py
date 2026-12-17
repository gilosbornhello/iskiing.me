"""Procedural albedo, contact shadows, ground cover and a cutout shadow for the table."""
import math
import numpy as np
import shapely
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

from survey import PATHS, BORDER, BUILDINGS, CACHE, LIFTS, PUBLIC, RNG, DATUM
from terrain import (XX, YY, X0, Y0, W, H, OUTLINE, SPACING, sample, noise, mix, fade)

# Sun arrives from the front left of the default camera, shadows run to the right uphill.
LIGHT = np.array([-.90,-.63,1.18])


def xy_to_px(x,y):
    return ((x-X0)/SPACING,(y-Y0)/SPACING)


def trees(t):
    step=14.5
    x,y=np.meshgrid(np.arange(X0,-X0,step),np.arange(Y0,-Y0,step))
    x+=RNG.uniform(-step*.48,step*.48,x.shape)
    y+=RNG.uniform(-step*.48,step*.48,y.shape)
    inside=shapely.contains_xy(OUTLINE.buffer(-12),x,y)
    x,y=x[inside],y[inside]
    z=t.height(x,y)
    richness=noise(145)*.52+noise(67)*.33+noise(23)*.15
    clusters=sample(richness,x,y)
    slopes=np.hypot(*np.gradient(t.z,SPACING))
    alpine=fade((z-420)/130)*.68+fade((sample(slopes,x,y)-.43)/.28)*.38
    density=np.clip(.79+clusters*.46-alpine,.06,.97)
    good=(RNG.random(len(x))<density)&(sample(t.clear,x,y)<.40)
    x,y,z,clusters,alpine=[v[good] for v in (x,y,z,clusters,alpine)]
    # Broad age distribution with smaller trees at the tree line.
    height=np.clip((RNG.normal(21,5,len(x))+clusters*4.8)*(1.-alpine*.48),5.8,35)
    # Give the tight cross turns a low treeline so portrait chase shots
    # can swing across either side of the hairpin without entering a crown.
    racing=np.vstack([PATHS[key]['p'] for key in ('SX','SBX')])
    dist=cKDTree(racing).query(np.c_[x,y])[0]
    height=np.minimum(height,10+25*fade((dist-35)/28))
    shade=RNG.random(len(x))+.14*clusters-.25*alpine
    kind=np.clip((shade*4).astype(int),0,3)
    phi=RNG.uniform(0,6.283,len(x))
    lean=RNG.uniform(.75,1.13,len(x))
    records=np.column_stack((x,y,z,kind,height,phi,lean))
    print(f'Forest: {len(records):,} snow-covered firs and larches')
    return records,richness


def scree(t):
    rock_field=noise(80)
    x=RNG.uniform(X0,-X0,10400)
    y=RNG.uniform(Y0,-Y0,len(x))
    steep=np.hypot(*np.gradient(t.z,SPACING))
    good=(shapely.contains_xy(OUTLINE.buffer(-12),x,y)&(sample(t.clear,x,y)<.65)
          &(sample(rock_field,x,y)+3.4*sample(steep,x,y)>2.08))
    x,y=x[good],y[good]
    z=t.height(x,y)
    r=RNG.uniform(2.,9.5,len(x))
    return np.column_stack([x,y,z,RNG.integers(4,7,len(x)),r,
                            RNG.uniform(0,6.28,len(x)),RNG.uniform(.58,1.36,len(x))])


def contact_shadows(t,forest):
    dims=(len(XX[0]),len(YY))
    occlusion=Image.new('L',dims)
    cast=Image.new('L',dims)
    ao=ImageDraw.Draw(occlusion)
    umbra=ImageDraw.Draw(cast)
    # Ground receiver, foreshorten shadows on steep slopes.
    dy,dx=np.gradient(t.z,SPACING)
    x,y,z,k,h,_,wide=forest.T
    local_lean=LIGHT[2]-sample(dx,x,y)*LIGHT[0]-sample(dy,x,y)*LIGHT[1]
    shift=-LIGHT[None,:2]/np.clip(local_lean[:,None],.76,1.94)
    for (x,y,z,kind,h,_,width),(sx,sy) in zip(forest,shift):
        u,v=xy_to_px(x,y)
        Ht=h/SPACING
        r=Ht*(.30 if kind<4 else .78)*width
        ao.ellipse([u-r*1.2,v-r*1.2,u+r*1.2,v+r*1.2],fill=205)
        umbra.polygon([(u-sy*r,v+sx*r),(u+sx*Ht*.4-sy*r*.75,v+sy*Ht*.4+sx*r*.75),
                       (u+sx*Ht,v+sy*Ht),(u+sx*Ht*.4+sy*r*.75,v+sy*Ht*.4-sx*r*.75),
                       (u+sy*r,v-sx*r)],fill=194 if kind<4 else 150)
    for b in BUILDINGS:
        shape=np.array(b['shape'])
        shift=-LIGHT[:2]/LIGHT[2]*25
        for a,c in zip(shape,shape[1:]):
            umbra.polygon([xy_to_px(*p) for p in (a,c,c+shift,a+shift)],fill=205)
    for lift in LIFTS:
        for p in lift['p']:
            h=15
            umbra.line([xy_to_px(*p),xy_to_px(*(p-LIGHT[:2]*h/LIGHT[2]))], fill=155,width=1)
    soft=np.asarray(occlusion.filter(ImageFilter.GaussianBlur(3.4)),dtype='f')/255
    tight=np.asarray(occlusion.filter(ImageFilter.GaussianBlur(1.1)),dtype='f')/255
    penumbra=np.asarray(cast.filter(ImageFilter.GaussianBlur(.68)),dtype='f')/255
    return soft*.35+tight*.28+penumbra*.63


def paint_lights(poles):
    # Receiver intensity on the snow. A single-channel map avoids a dynamic
    # light pass for each of the dozens of fixtures in the WebGL view.
    field=np.zeros_like(XX)
    def spill(pt,axis,radius,power):
        x,y=pt
        x0,y0=xy_to_px(x,y)
        d=math.ceil(radius*3/SPACING)
        idx=np.s_[max(0,int(y0)-d):int(y0)+d,max(0,int(x0)-d):int(x0)+d]
        dx,dy=XX[idx]-x,YY[idx]-y
        a=(dx*axis[0]+dy*axis[1])/radius
        b=(dy*axis[0]-dx*axis[1])/(radius*1.42)
        field[idx]+=power*np.exp(-.92*(a*a+b*b))
    for p in poles:
        yaw=p['angle']
        spill(p['aim'],(math.cos(yaw),math.sin(yaw)),21.,.88)
    for lift in LIFTS:
        for pt in (lift['p'][0],lift['p'][-1]):spill(pt,(1,0),25.,.74)
    for b in BUILDINGS:
        for u,v in zip(b['shape'][:-1],b['shape'][1:]):
            for q in np.linspace(u,v,max(1,math.ceil(math.dist(u,v)/24)),endpoint=False):
                spill(q,(1,0),13.,.71)
    img=Image.fromarray(np.uint8(np.clip(field[::-1],0,1)*255))
    img.save(PUBLIC/'lighting.webp',lossless=True,method=4)
    print('Trail lighting',len(poles),'fixtures')


def paint_locator(t):
    """North-up, equal-scale terrain relief for the optional live journey map.
    Image X increases east and Y increases south. No random samples here, so the
    layer is independent of the instancing / traffic generation sequence.
    """
    surface=gaussian_filter(t.z,3.6)+DATUM
    west,north=np.gradient(surface,SPACING)
    slope=np.hypot(west,north)
    # North-west raking light. Darker hachures at 100 m, finer at 25 m.
    sun=np.clip(-.68*west-.61*north,-.56,.54)
    interval=np.maximum(.42,slope*3.3)
    major=np.exp(-np.square(((surface+50)%100-50)/(interval*1.25)))
    minor=np.exp(-np.square(((surface+12.5)%25-12.5)/interval))
    lines=.23*major+.16*minor
    pistes=1.-fade((t.piste+3)/11.)
    white=np.clip(.92*pistes+.21*t.clear,0.,1.)
    rgb=np.empty((*surface.shape,3),dtype='u1')
    for k in range(3):
        base=mix([179,205,215][k],[208,224,231][k],fade((surface-1650)/430))
        base+=sun*[94,76,65][k]
        base=mix(base,[51,103,130][k],lines)
        base=mix(base,[250,253,255][k],white)
        base=mix(base,[137,156,170][k],t.roads*.52)
        rgb[:,:,k]=np.uint8(np.clip(base,0,255))
    paper=Image.fromarray(np.transpose(rgb[::-1,::-1],(1,0,2)))
    def plan(p):
        return [((-y-Y0)/SPACING,(-x-X0)/SPACING) for x,y in p]
    mask=Image.new('L',paper.size)
    ImageDraw.Draw(mask).polygon(plan(BORDER),fill=255)
    draw=ImageDraw.Draw(paper)
    draw.line(plan(BORDER),fill=(107,151,181),width=6)
    for building in BUILDINGS:
        draw.polygon(plan(building['shape']),fill=(132,155,170),outline=(242,250,252),width=2)
    paper.putalpha(mask)
    paper.resize((H//3,W//3),Image.Resampling.LANCZOS).save(
        PUBLIC/'locator.webp',quality=90,method=5,alpha_quality=90)


def paint(t,poles):
    paint_locator(t)
    paint_lights(poles)
    forest,growth=trees(t)
    instances=np.vstack([forest,scree(t)])
    np.save(CACHE/'populations.npy',instances.astype('<f4'))
    # Store transformations compactly. UTC-independent, seeded variation is frozen at build time.
    packed=np.empty((len(instances),7),dtype='<u2')
    packed[:,:3]=np.round((instances[:,:3]+[1920,1600,0])*[16,16,32])
    packed[:,3]=instances[:,3]
    packed[:,4:]=np.round(instances[:,4:]*[100,1000,1000])
    packed.tofile(PUBLIC/'forest.bin')
    shade=contact_shadows(t,instances)
    variation=noise(185)*.51+noise(52)*.29+noise(11)*.16+noise(4)*.12
    transition=fade((t.piste-.85+variation*2)/4.0)
    type_factor=fade((t.z-170)/335)
    cover=(.55+.20*np.clip(growth,-1,1)+.28*np.minimum(1,shade))*transition
    ao=np.clip((gaussian_filter(t.z,8)-t.z)*.12,0,.44)
    shade=np.clip(shade*.67+t.urban*.51+ao+.19*t.edge,0,1)
    color=np.empty((*XX.shape,3),dtype='u1')
    # Cool in shadow, warm on the freshly packed piste. Leave room for Lambert lighting.
    for channel in range(3):
        base=mix([250,252,254][channel],[193,218,235][channel],cover)
        base+=variation*[9,8,6][channel]*transition
        base+=type_factor*[4,3,1][channel]
        base-=t.flow*[3,2,1][channel]
        base=mix(base,[142,163,181][channel],t.roads)
        base=mix(base,[82,122,163][channel],shade)
        color[:,:,channel]=np.clip(base,0,255).astype('u1')
    img=Image.fromarray(color[::-1])
    img.save(CACHE/'snow.png',compress_level=3)
    # Soft shadow with an exact imprint of the island silhouette.
    blur=Image.new('L',(1024,1024))
    outline=[((x+2400)/4800*1024,(-y+2400)/4800*1024) for x,y in BORDER]
    ImageDraw.Draw(blur).polygon(outline,fill=255)
    near=np.array(blur.filter(ImageFilter.GaussianBlur(10)),dtype='f')
    far=np.array(blur.filter(ImageFilter.GaussianBlur(40)),dtype='f')
    img=Image.new('RGBA',blur.size,(44,82,115,255))
    img.putalpha(Image.fromarray(np.uint8(.50*near+.46*far)))
    img.save(PUBLIC/'shadow.webp',lossless=True,method=4)
    return instances
