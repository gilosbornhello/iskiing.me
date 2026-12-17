"""Generate a continuous, skiable terrain mesh and the scene's spatial masks."""
import math
import aerials as ae
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, zoom
from scipy.spatial import Delaunay, cKDTree

from survey import (APRON, BORDER, BUILDINGS, CACHE, CARPETS, LANES, LIFTS, PATHS, RNG,
                    ground, length, sideways, unit, way, SOURCE, DATUM)

# 2 m working grid. This is interpolation support, not the source survey resolution.
SPACING = 2
W, H = 3840, 3200
X0,Y0 = -W/2,-H/2
XS = np.arange(X0,-X0+1,SPACING,dtype='f')
YS = np.arange(Y0,-Y0+1,SPACING,dtype='f')
XX,YY = np.meshgrid(XS,YS)
OUTLINE = shapely.Polygon(BORDER)
shapely.prepare(OUTLINE)
# Length along the mapped centreline, lip height, run-in and landing in plan metres.
JUMPS = {'SS':[(309,4.1,24,31),(431,4.9,25,33),(552,5.6,26,34)],
         'MO':[(65,1.0,5,12),(214,1.2,6,14)],'AE':[(ae.LIP,ae.ACTIVE[3],ae.ACTIVE[5],ae.FLIGHT)]}
AE_POINT=PATHS['AE']['p'][0]
AE_DIR=unit(PATHS['AE']['p'][-1]-AE_POINT)
AE_SIDE=sideways(AE_DIR)
PIPE_POINT = PATHS['HP']['p'][0]
PIPE_DIR = unit(PATHS['HP']['p'][-1]-PIPE_POINT)
PIPE_SIDE = sideways(PIPE_DIR)
PIPE_PLAN = math.cos(math.radians(18))*220


def mix(a,b,k):
    return a+(b-a)*k


def fade(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)


def noise(scale, rng=RNG):
    a=rng.standard_normal((round(H/scale)+1,round(W/scale)+1),dtype=np.float32)
    return zoom(a,(len(YS)/len(a),len(XS)/a.shape[1]),order=3)


def subgrid(points, margin):
    lo,hi=np.min(points,axis=0)-margin,np.max(points,axis=0)+margin
    return (slice(*np.searchsorted(YS,[lo[1],hi[1]])),slice(*np.searchsorted(XS,[lo[0],hi[0]])))


def sample(a,x,y,order=1):
    x,y=np.broadcast_arrays(x,y)
    coords=[(y.ravel()-Y0)/SPACING,(x.ravel()-X0)/SPACING]
    return map_coordinates(a,coords,order=order,mode='nearest',prefilter=False).reshape(x.shape)


def local(points, pad, field=XX):
    idx=subgrid(points,pad)
    xx,yy=XX[idx],YY[idx]
    xy=np.column_stack((xx.ravel(),yy.ravel()))
    nearest,ii=cKDTree(points).query(xy)
    return idx,nearest.reshape(xx.shape),ii.reshape(xx.shape)


def local_path(p, margin):
    """Project local DEM points onto their nearest segment, with end clamping."""
    idx,d,i=local(p,margin)
    x,y=XX[idx],YY[idx]
    i=np.minimum(i,len(p)-2)
    dp=p[i+1]-p[i]
    frac=((x-p[i,0])*dp[...,0]+(y-p[i,1])*dp[...,1]) / (dp[...,0]**2+dp[...,1]**2)
    i=np.where(frac<0,np.maximum(0,i-1),i)
    tangent=unit(p[i+1]-p[i])
    difx,dify=x-p[i,0],y-p[i,1]
    along=length(p)[i]+tangent[...,0]*difx+tangent[...,1]*dify
    across=tangent[...,0]*dify-tangent[...,1]*difx
    return idx,d,along,across


def ae_xy(along,across):
    return AE_POINT+np.asarray(along)[...,None]*AE_DIR+np.asarray(across)[...,None]*AE_SIDE


def ae_axes(x,y):
    x=x-AE_POINT[0]
    y=y-AE_POINT[1]
    return x*AE_DIR[0]+y*AE_DIR[1],x*AE_SIDE[0]+y*AE_SIDE[1]


def pipe_xy(along,across):
    return PIPE_POINT+np.asarray(along)[...,None]*PIPE_DIR+np.asarray(across)[...,None]*PIPE_SIDE


def pipe_profile(across):
    """22 m between lips, circular transitions to near-vertical 7.2 m walls."""
    a=np.abs(across)
    theta=math.radians(82)
    r=7.2/(1-math.cos(theta))
    flat=11-r*math.sin(theta)
    arc=np.clip(a-flat,0,r*math.sin(theta))
    rise=r-np.sqrt(np.maximum(0,r*r-arc*arc))
    return np.where(a<=11,rise,7.2*(1-fade((a-14.5)/8.0)))


def slope_profile(u, h, runway, landing):
    # A concave transition, a defined lip and a knuckle tapering into the landing.
    return h*np.where(u<0,np.clip((u+runway)/runway,0,1)**2,1-fade(u/min(landing*.60,12.)))


def triangulate(xy,outer=False):
    """The same rim closes the miniature and the hole in the distant landscape.

    Clip the Delaunay triangles by their centres, then validate *every* boundary
    edge. This catches holes or a shortcut across a bend if the samples change.
    """
    # Use the actual stored float coordinates. Near-collinear double-precision
    # rim points can otherwise produce sliver faces that collapse in Blender.
    coordinates=xy.astype('f').astype('d')
    simplices=Delaunay(coordinates).simplices
    centres=coordinates[simplices].mean(axis=1)
    boundary=shapely.Polygon(coordinates[:len(BORDER)])
    interior=shapely.contains_xy(boundary,*centres.T)
    faces=simplices[~interior if outer else interior]
    edges=np.vstack((faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]))
    edges,counts=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    assert counts.max()==2 and np.unique(faces).size==len(xy)
    actual=set(map(tuple,edges[counts==1]))
    loops=[np.arange(len(BORDER))]
    if outer:loops.append(len(BORDER)+np.arange(4))
    expected={tuple(sorted((i,j))) for ring in loops for i,j in zip(ring,np.roll(ring,-1))}
    assert actual==expected, f'Check the {len(actual^expected)} unmatched boundary edges'
    return faces


class Terrain:
    def __init__(self):
        self.z=ground(XX,YY).astype('f')
        self.piste=np.full_like(XX,1000)
        self.edge=np.zeros_like(XX)
        self.res=np.zeros_like(XX,dtype=np.uint8)
        self.clear=np.zeros_like(XX)
        self.roads=np.zeros_like(XX)
        self.park=np.zeros_like(XX)
        self.urban=np.zeros_like(XX)
        self.flow=np.zeros_like(XX)
        self.trails()
        self.plazas()
        self.scenery()
        self.competition()
        # Finish loading decks after snow furniture. The upper 5 station abuts the
        # race area and would otherwise inherit several metres of cross-slope.
        for line in [l['p'] for l in LIFTS]+[way(956358945)]:
            for x,y in (line[0],line[-1]):
                idx=subgrid([[x,y]],34)
                distance=np.hypot(XX[idx]-x,YY[idx]-y)
                self.z[idx]=mix(self.z[idx],sample(self.z,x,y),1-fade((distance-15)/12))
                self.res[idx]=np.maximum(self.res[idx],np.where(distance<20,2,0))

    def trails(self):
        weighted,weight=np.zeros_like(XX),np.zeros_like(XX)
        for route in PATHS.values():
            if route['id'] in ['HP','SS']: continue
            p=route['p']
            radius=route['corridor']*.5
            idx,d,i=local(p,radius+28)
            is_park=route['level']=='park'
            # Do not exaggerate steep cross-slopes: blend the inclined track bed back into the DEM.
            spine=ground(*p.T)
            heights=gaussian_filter1d(spine,4.4,mode='nearest')
            influence=1-fade((d-radius*.42)/(radius*.7+10))
            weighted[idx]+=heights[i]*influence
            weight[idx]+=influence
            off=d-radius
            self.res[idx]=np.maximum(self.res[idx],np.where(d<radius+8,2 if is_park else 1,0))
            self.piste[idx]=np.minimum(self.piste[idx],off)
            self.flow[idx]=np.maximum(self.flow[idx],(np.cos(d*1.55)*.5+.5)*fade(-off*.4))
        # A shallow berm at the edge of the groomed slope.
        self.z=mix(self.z,weighted/np.maximum(.0001,weight),np.minimum(1,weight)*.80)
        self.z+=.47*np.exp(-((self.piste-1.2)/2.9)**2)
        self.clear=1-fade((self.piste-3.5)/9)
        self.edge=np.exp(-((self.piste-.25)/1.9)**2)
        for points in [l['p'] for l in LIFTS]+[way(956358945)]:
            # Resample for line clearings, without relying on OSM tower spacing.
            ticks=np.linspace(0,length(points)[-1],400)
            basis=np.column_stack([np.interp(ticks,length(points),v) for v in points.T])
            idx,d,_=local(basis,19)
            self.clear[idx]=np.maximum(self.clear[idx],1-fade((d-12)/7))
        for p in CARPETS:
            idx,d,_=local(np.linspace(*p,110),14)
            self.clear[idx]=np.maximum(self.clear[idx],1-fade((d-5)/6))
            self.piste[idx]=np.minimum(self.piste[idx],d-6)

    def plazas(self):
        for x,y,a,b in APRON:
            idx=subgrid([[x,y]],max(a,b)+45)
            q=np.hypot((XX[idx]-x)/a,(YY[idx]-y)/b)
            self.clear[idx]=np.maximum(self.clear[idx],1-fade((q-.96)*2.4))
            self.piste[idx]=np.minimum(self.piste[idx],(q-1)*min(a,b))
        for p in LANES:
            idx,d,_=local(p,26)
            self.clear[idx]=np.maximum(self.clear[idx],1-fade((d-8)/12))
            self.roads[idx]=np.maximum(self.roads[idx],1-fade((d-5.5)/2))
        for b in BUILDINGS:
            shape=np.asarray(b['shape'])
            poly=shapely.Polygon(shape).buffer(0)
            idx=subgrid(shape,30)
            x,y=XX[idx],YY[idx]
            d=shapely.distance(shapely.points(x,y),poly)
            self.urban[idx]=np.maximum(self.urban[idx],1-fade((d-1)/16))
            self.clear[idx]=np.maximum(self.clear[idx],1-fade((d-4)/12))
            z=float(np.median(sample(self.z,*shape.T)))
            self.z[idx]=mix(self.z[idx],z,1-fade((d-1.)/6.3))
            b['height']=round(z,2)
        # Platforms at terminals only. Their mapped difference in altitude is retained.
        for line in [l['p'] for l in LIFTS]+[way(956358945)]:
            for p in (line[0],line[-1]):
                x,y=p
                idx=subgrid([p],46)
                d=np.hypot(XX[idx]-x,YY[idx]-y)
                self.clear[idx]=np.maximum(self.clear[idx],1-fade((d-16)/13))
                self.z[idx]=mix(self.z[idx],sample(self.z,x,y),1-fade((d-17)/22))

    def scenery(self):
        damp=fade((self.piste-3.)/19.)*(1-self.urban)
        self.z+=(noise(29)*1.7+noise(12)*.76+noise(6)*.25)*damp
        self.z+=noise(9)*.10
        self.z=self.z.astype('f')

    def competition(self):
        for key in ['SS','SBX','SX','MO','AE','PGS','ZP']:
            path=PATHS[key]['p']
            idx,d,s,u=local_path(path,42)
            z=self.z[idx]
            track=np.interp(s,length(path),gaussian_filter1d(sample(self.z,*path.T),6))
            k=1-fade((d-(14 if key in ['SS','PGS','MO'] else 9))/10.)
            if key=='AE':
                # Fit the stadium at both ends. Keep the site elevation fixed
                # to the local datum and the event's 27 m upper vertical drop.
                points=PATHS['AE']['p']
                self.ae_table=(float(ground(*points[0]))-27+float(ground(*points[-1]))+ae.FALL)*.5
                track=self.ae_table+ae.profile(s)
                k=fade((s+13)/13)*fade((ae.END+13-s)/13)*(1-fade((np.abs(u)-11)/11))
            if key=='PGS': k*=fade(s/30)*fade((length(path)[-1]-s)/27)
            self.park[idx]=np.maximum(self.park[idx],k)
            self.res[idx]=np.maximum(self.res[idx],(k>0)*2)
            if key in ('SX','SBX'):
                # Bank the outside of hairpins, flatten the inside. Both
                # disciplines cross the *same* snow after they rejoin.
                if key=='SBX': k*=fade((s-260)/50)*fade((780-s)/55)
                heading=np.unwrap(np.arctan2(*np.gradient(path,axis=0).T[::-1]))
                bend=gaussian_filter1d(np.gradient(heading,length(path)),10)
                bank=np.interp(s,length(path),np.clip(bend*10,-.31,.31))
                rolls=.74*np.sin(s*.157+.9*np.cos(s*.047))+.18*np.sin(s*.315)
                track+=(rolls*(1-np.abs(bank)*2)-u*bank)*fade(np.minimum(s-15,length(path)[-1]-s-15)/29)
            if key=='ZP':
                # Independently mapped narrow mogul lane passing under line 1.
                inside=fade((s-25)/14)*fade((255-s)/18)*fade((6.3-np.abs(u))/2)
                k*=inside
                track+=.32*(1+np.cos(s*1.3+1.7*np.cos(u*1.1)))*(.54+.46*np.cos(u*1.85))
                self.res[idx]=np.maximum(self.res[idx],(inside>.12)*3)
            if key=='MO':
                # A 250 m course at 28 degrees and a 19 m competition strip.
                plan=250*math.cos(math.radians(28))
                finish=sample(self.z,*path[-1])+.38
                grade=finish+(plan-np.clip(s-22,0,plan))*math.tan(math.radians(28))
                f=fade((s-1)/21)*fade((length(path)[-1]-s)/max(1,length(path)[-1]-22-plan))
                track=grade+.36*(1-np.clip(s/length(path)[-1],0.,1.))
                # Two jumps separating regular zipper-line moguls.
                bumps=(.47+.47*np.cos((s+1.7*np.cos(u*.84))*1.28))*(.5+.5*np.cos(u*1.68))
                padding=np.minimum(np.abs(s-65),np.abs(s-214))
                track+=bumps*fade((padding-6)/8)*fade((9.5-np.abs(u))/1.8)*f
                self.res[idx]=np.maximum(self.res[idx],(k>.5)*3)
            for center,height,run,land in JUMPS.get(key,[]):
                if key=='AE': continue  # analytic jump blocks are applied after gridding
                shape=slope_profile(s-center,height,run,land)
                w={'AE':5.,'MO':11.,'SS':7.2}[key]
                lip=shape*(1-fade((np.abs(u)-w)/4))
                track+=lip
                self.res[idx]=np.maximum(self.res[idx],(lip>.01)*3)
            self.z[idx]=mix(z,track,k)
        axis=PATHS['HP']['p']
        idx,d,_=local(axis,44.)
        x,y=XX[idx],YY[idx]
        a=(x-PIPE_POINT[0])*PIPE_DIR[0]+(y-PIPE_POINT[1])*PIPE_DIR[1]
        b=(x-PIPE_POINT[0])*PIPE_SIDE[0]+(y-PIPE_POINT[1])*PIPE_SIDE[1]
        self.pipe_start=float(ground(*pipe_xy(20+PIPE_PLAN*.5,0)))+110*math.sin(math.radians(18))-.6
        # Form the flat base of the track here, add the vertical walls analytically when sampling.
        grade=self.pipe_start-(a-20)*math.tan(math.radians(18))
        f=fade((a+12)/32)*fade((259-a)/30)*(1-fade((np.abs(b)-14.5)/15))
        self.z[idx]=mix(self.z[idx],grade,f)
        self.clear[idx]=np.maximum(self.clear[idx],1-fade((d-19)/10))
        self.park[idx]=np.maximum(self.park[idx],f)
        self.piste[idx]=np.minimum(self.piste[idx],d-19)
        self.res[idx]=np.maximum(self.res[idx],(d<26)*2)

    def height(self,x,y):
        x,y=np.broadcast_arrays(x,y)
        a=(x-PIPE_POINT[0])*PIPE_DIR[0]+(y-PIPE_POINT[1])*PIPE_DIR[1]-20
        b=(x-PIPE_POINT[0])*PIPE_SIDE[0]+(y-PIPE_POINT[1])*PIPE_SIDE[1]
        walls=pipe_profile(b)*fade(a/7)*fade((PIPE_PLAN-a)/9)
        base=sample(self.z,x,y)+walls
        along,across=ae_axes(x,y)
        strength=fade((along+3)/3)*fade((ae.END+3-along)/3)*fade((11-np.abs(across))/2)
        return mix(base,self.ae_table+ae.profile(along)+ae.lip(along,across),strength)

    def mesh(self):
        """Variable-density triangulation with a checked boundary. Reserve sub-metre sampling for lips and bumps."""
        all_points=[BORDER]
        for region,step in enumerate([15.4,5.9,3.6,1.05]):
            xstart,ystart,xend,yend=(605,-340,1490,770) if region==3 else (X0,Y0,-X0,-Y0)
            if region==3: xstart,yend=220,978
            xi,yi=np.meshgrid(np.arange(xstart,xend,step),np.arange(ystart,yend,step))
            xi+=RNG.uniform(-step*.31,step*.31,xi.shape)
            yi+=RNG.uniform(-step*.31,step*.31,yi.shape)
            mask=sample(self.res,xi,yi,0)==region
            x,y=xi[mask],yi[mask]
            inside=shapely.contains_xy(OUTLINE,x,y)
            a=(x-PIPE_POINT[0])*PIPE_DIR[0]+(y-PIPE_POINT[1])*PIPE_DIR[1]-20
            b=(x-PIPE_POINT[0])*PIPE_SIDE[0]+(y-PIPE_POINT[1])*PIPE_SIDE[1]
            ok=inside & ~((np.abs(b)<23)&(a>-6)&(a<PIPE_PLAN+6))
            u,v=ae_axes(x,y)
            ok&=~((u>=ae.KNOLL-17.3)&(u<=ae.KNOLL-4.45)&(v>=-6.38)&(v<=6.38))
            ok&=~((np.minimum(np.abs(u-ae.KNOLL),np.abs(u-ae.TOE))<2.05)&(np.abs(v)<10.6))
            all_points.append(np.stack([x[ok],y[ok]],-1))
        all_points.append(ae_xy(*ae.grid()))
        across=np.array([2.7,3.95,5.35,6.66,7.76,8.75,9.48,10.05,10.49,10.78,10.92,11,11.45,12,14.5,16.,17.5,19,20.5,22.5])
        a,b=np.meshgrid(np.r_[-4, np.linspace(0,PIPE_PLAN,114),PIPE_PLAN+4],np.r_[-across[::-1],0,across])
        all_points.append(pipe_xy(a.ravel()+20,b.ravel()))
        xy=np.concatenate(all_points)
        faces=triangulate(xy)
        verts=np.c_[xy,self.height(*xy.T)]
        assert np.isfinite(verts).all()
        assert np.allclose(xy[:len(BORDER)],BORDER)
        uv=(xy-[X0,Y0])/[W,H]
        np.savez(CACHE/'relief.npz',v=verts.astype('f'),f=faces.astype('i'),uv=uv.astype('f'),
                 n=len(BORDER))
        print(f"Surface: {len(verts):,} vertices, {len(faces):,} triangles, relief {np.ptp(verts[:,2]):.1f} m")
        self.landscape(verts[:len(BORDER)])
        return verts,faces

    def landscape(self,rim):
        """Optional outlying mountains for low-angle close-ups. Share the exact
        edge vertices with the table model so the two meshes cannot intersect."""
        rng=np.random.default_rng(2242)
        sample_heights=np.load(SOURCE/'horizon.npy')
        outer=np.array([[-9728,-9728],[9728,-9728],[9728,9728],[-9728,9728]])
        def grid(span,count,hole):
            values=np.linspace(-span,span,count+1)
            xy=np.stack(np.meshgrid(values,values),-1).reshape(-1,2)
            step=2*span/count
            xy+=rng.uniform(-step*.31,step*.31,xy.shape)
            return xy[~shapely.contains_xy(hole,xy[:,0],xy[:,1])]
        near=grid(2650,148,OUTLINE.buffer(13))
        middle=grid(5120,143,shapely.box(-2683,-2683,2683,2683))
        far=grid(9645,135,shapely.box(-5160,-5160,5160,5160))
        xy=np.vstack((BORDER,outer,near,middle,far))
        faces=triangulate(xy,outer=True)
        z=map_coordinates(sample_heights,(xy/76+128).T,order=3,mode='nearest')-DATUM
        xyz=np.column_stack((xy,z))
        xyz[:len(BORDER)]=rim
        np.savez(CACHE/'landscape.npz',v=xyz.astype('f'),f=faces.astype('i'))
