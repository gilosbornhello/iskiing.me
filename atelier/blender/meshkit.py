"""Small Blender mesh construction helpers. Local units are survey metres until bake()."""
import math
from functools import lru_cache

import bpy
import numpy as np
from mathutils import Vector

TAU=math.tau
SNOW="F4FAFF"
ICE="B6D6E6"
STEEL="516579"
STEEL_L="93AEBD"
DARK="1B3348"
INK="102333"
RED="F64735"
OCHRE="F99B28"
GLASS="31607A"
WOOD="AC643F"
BARK="5A3B34"


@lru_cache(maxsize=320)
def rgb(s):
    return tuple(int(s[i:i+2],16)/255. for i in (0,2,4))+(1.,)


def tint(color,k):
    return ''.join(f'{min(255,int(a*k*255)):02X}' for a in rgb(color)[:3])


def material():
    name='Enamel • Vertex pigments'
    if name in bpy.data.materials: return bpy.data.materials[name]
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    graph=mat.node_tree
    shader=graph.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.76
    attribute=graph.nodes.new('ShaderNodeVertexColor')
    attribute.layer_name='Pigment'
    attribute.location=(-520,130)
    graph.links.new(attribute.outputs['Color'],shader.inputs['Base Color'])
    return mat


class Piece:
    def __init__(self):
        self.v=[]
        self.faces=[]
        self.c=[]

    def face(self,idx,color):
        self.faces.append(tuple(idx))
        self.c.append(color)

    def poly(self,xyz,color):
        j=len(self.v)
        self.v.extend(xyz)
        self.face(range(j,len(self.v)),color)

    def add(self,other,pos=(0,0,0),yaw=0,scale=(1,1,1)):
        offset=len(self.v)
        c,s=math.cos(yaw),math.sin(yaw)
        if isinstance(scale,(int,float)): scale=(scale,)*3
        sx,sy,sz=scale
        a,b,d=pos
        self.v.extend((c*x*sx-s*y*sy+a,s*x*sx+c*y*sy+b,z*sz+d) for x,y,z in other.v)
        self.faces.extend(tuple(offset+i for i in f) for f in other.faces)
        self.c.extend(other.c)
        return self

    def loft(self,rings,colors,cap=True):
        """Counterclockwise horizontal loops, bottom to top, or rings oriented along a segment."""
        n=len(rings[0])
        j=len(self.v)
        for ring in rings:
            assert len(ring)==n
            self.v.extend(ring)
        if isinstance(colors,str): colors=[colors]*(len(rings)-1)
        if cap: self.face(reversed(range(j,j+n)),colors[0] if isinstance(colors[0],str) else colors[0][0])
        for k in range(len(rings)-1):
            for i in range(n):
                a=j+k*n+i
                b=j+k*n+(i+1)%n
                self.face([a,b,b+n,a+n],colors[k] if isinstance(colors[k],str) else colors[k][i%len(colors[k])])
        if cap: self.face(range(len(self.v)-n,len(self.v)),colors[-1] if isinstance(colors[-1],str) else colors[-1][0])

    def box(self,ctr,dims,color,bevel=0):
        x,y,z=ctr
        w,d,h=[k*.5 for k in dims]
        a=rect(x,y,w*2,d*2,z-h,bevel)
        b=[(u,v,z+h) for u,v,_ in a]
        self.loft([a,b],color)
        return self

    def tube(self,a,b,r,color,n=7,r2=None,cap=True):
        if r2 is None: r2=r
        a,b=Vector(a),Vector(b)
        d=b-a
        if d.length<1.e-6: return self
        d.normalize()
        normal=d.cross(Vector((0,0,1)) if abs(d.z)<.92 else Vector((0,1,0))).normalized()
        bitangent=d.cross(normal).normalized()
        directions=[normal*math.cos(i*TAU/n)+bitangent*math.sin(i*TAU/n) for i in range(n)]
        self.loft([[tuple(a+v*r) for v in directions],[tuple(b+v*r2) for v in directions]],color,cap)
        return self

    def line(self,points,r,color,n=5,cap=False):
        for a,b in zip(points,points[1:]): self.tube(a,b,r,color,n,cap=cap)
        return self

    def oval(self,ctr,dims,color,n=10,k=5):
        x,y,z=ctr
        sx,sy,sz=dims
        rings=[]
        for j in range(k+1):
            ang=((j+.16)/(k+.32)-.5)*math.pi
            rings.append(circle(x,y,sx*math.cos(ang),sy*math.cos(ang),z+sz*math.sin(ang),n))
        self.loft(rings,color)
        return self

    def bake(self,name,collection,smooth=False):
        assert len(self.v)>0, name
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata((np.array(self.v)*.001).tolist(),[],self.faces)
        mesh.materials.append(material())
        mesh.update()
        attr=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='CORNER')
        colors=np.array([rgb(s) for s in self.c],dtype='f')
        expanded=np.repeat(colors,[len(f) for f in self.faces],axis=0)
        attr.data.foreach_set('color_srgb',expanded.ravel())
        if smooth:
            mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
        obj=bpy.data.objects.new(name,mesh)
        collection.objects.link(obj)
        return obj


def rect(x,y,w,d,z,r=0):
    a,b=w*.5,d*.5
    r=min(r,a*.94,b*.94)
    outline=((-a,-b),(a,-b),(a,b),(-a,b)) if r==0 else ((-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),
        (a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r))
    return [(x+u,y+v,z) for u,v in outline]


def circle(x,y,rx,ry,z,n=12,phase=0):
    return [(x+rx*math.cos(i*TAU/n+phase),y+ry*math.sin(i*TAU/n+phase),z) for i in range(n)]


def collection(name,parent=None):
    c=bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


def gable(p,origin,w,d,height,roof,eaves):
    x,y,z=origin
    for side in [-1,1]:
        a=[(x-w/2,y,z+height),(x-w/2,y+side*d*.5,z),
           (x+w/2,y+side*d*.5,z),(x+w/2,y,z+height)]
        if side<0: a=a[::-1]
        p.loft([a,[(u,v,t+min(.65,height*.18)) for u,v,t in a]],eaves)
        p.loft([[(u,v,t+min(.65,height*.18)) for u,v,t in a],
                [(u,v,t+min(.65,height*.18)+min(.5,height*.14)) for u,v,t in a]],roof)
    for side in [-1,1]:
        face=[(x+side*w*.49,y-d/2,z),(x+side*w*.49,y+d/2,z),(x+side*w*.49,y,z+height)]
        p.poly(face if side>0 else face[::-1],eaves)
