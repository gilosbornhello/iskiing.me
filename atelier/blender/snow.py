"""Close-up grain for Cycles, applied *after* the portable GLB has been exported.
The web renderer has its own shader with screen-space filtering.
"""
import bpy


def groom():
    mat=bpy.data.materials['Snow • Machine groomed and powder']
    G=mat.node_tree
    surface=G.nodes.get('Principled BSDF')
    surface.location=(640,150)
    G.nodes.get('Material Output').location=(940,150)
    tex=next(n for n in G.nodes if n.type=='TEX_IMAGE')
    tex.location=(-80,510)

    def make(name,x,y,label):
        n=G.nodes.new('ShaderNode'+name)
        n.location=(x,y)
        n.label=label
        return n

    def mathnode(op,x,y,label,a,b=0,c=0):
        n=make('Math',x,y,label)
        n.operation=op
        for i,arg in enumerate((a,b,c)):
            if isinstance(arg,(int,float)):n.inputs[i].default_value=arg
            else:G.links.new(arg,n.inputs[i])
        return n.outputs[0]

    coord=make('TexCoord',-1320,100,'雪面坐标')
    cam=make('CameraData',-1320,-520,'距离')
    fade=make('MapRange',-1035,-520,'近景保留压雪纹')
    fade.clamp=True
    fade.interpolation_type='SMOOTHERSTEP'
    G.links.new(cam.outputs['View Distance'],fade.inputs['Value'])
    for k,value in [('From Min',.014),('From Max',.094),('To Min',1.),('To Max',0.)]:
        fade.inputs[k].default_value=value

    dot=make('VectorMath',-1090,140,'压雪机方向')
    dot.operation='DOT_PRODUCT'
    G.links.new(coord.outputs['Object'],dot.inputs[0])
    dot.inputs[1].default_value=(37800.,19500.,0.)
    wind=make('TexNoise',-1100,-122,'雪粒和风痕')
    wind.noise_dimensions='3D'
    wind.inputs['Scale'].default_value=460.
    wind.inputs['Detail'].default_value=5
    wind.inputs['Roughness'].default_value=.56
    G.links.new(coord.outputs['Object'],wind.inputs['Vector'])
    phase=mathnode('MULTIPLY_ADD',-856,120,'轻微波动',wind.outputs['Fac'],3.1,dot.outputs['Value'])
    sine=mathnode('SINE',-676,148,'畦纹',phase)
    ripple=mathnode('MULTIPLY_ADD',-660,-120,'压过的雪粒',wind.outputs['Fac'],1.94,-.97)
    cord=mathnode('MULTIPLY_ADD',-459,10,'细纹与雪粒',sine,.41,ripple)
    weight=mathnode('MULTIPLY',-265,10,'远景消退',cord,fade.outputs[0])
    level=mathnode('MULTIPLY_ADD',-70,8,'浅色调',weight,.22,1.)
    dye=make('MixRGB',240,410,'压雪与新雪')
    dye.blend_type='MULTIPLY'
    dye.inputs[0].default_value=1.
    G.links.new(tex.outputs['Color'],dye.inputs[1])
    G.links.new(level,dye.inputs[2])
    G.links.new(dye.outputs[0],surface.inputs['Base Color'])
    bump=make('Bump',213,-90,'结晶表面')
    bump.inputs['Strength'].default_value=.44
    bump.inputs['Distance'].default_value=.000006
    G.links.new(weight,bump.inputs['Height'])
    G.links.new(bump.outputs['Normal'],surface.inputs['Normal'])
