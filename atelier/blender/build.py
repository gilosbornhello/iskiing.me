"""Run in Blender 4.5 LTS in background mode. All authoring meshes are 1:1000."""
from pathlib import Path
import sys, json, math, time
import bpy
import numpy as np
from mathutils import Vector

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent.parent
CACHE=ROOT/'build/yunding'
sys.path.insert(0,str(HERE))
from meshkit import collection, Piece
from nature import island, spruce, stone
from village import village
from lifts import carriers, courses
from people import figure, gondola, chair, cabin_inside
from snow import groom

def terrain(collection):
    geo=np.load(CACHE/'relief.npz')
    v,faces,uv=geo['v'],geo['f'],geo['uv']
    mesh=bpy.data.meshes.new('Snowfield')
    mesh.from_pydata((v*.001).tolist(),[],faces.tolist())
    layer=mesh.uv_layers.new(name='Relief')
    layer.data.foreach_set('uv',np.ascontiguousarray(uv[faces.ravel()]).ravel())
    mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    mat=bpy.data.materials.new('Snow • Machine groomed and powder')
    mat.use_nodes=True
    graph=mat.node_tree
    tex=graph.nodes.new('ShaderNodeTexImage')
    tex.location=(-550,180)
    tex.image=bpy.data.images.load(str(CACHE/'snow.png'))
    tex.image.pack()
    tex.image.filepath='//snow.png'
    shader=graph.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.95
    graph.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    mesh.materials.append(mat)
    obj=bpy.data.objects.new('Snowfield',mesh)
    collection.objects.link(obj)
    obj['datum_m']=1570
    obj['model_scale']=.001
    obj['survey']='Copernicus GLO-30 · OSM · 2026-12-16'
    island(v[:int(geo['n'])]).bake('IceCore',collection)


def hinterland(col):
    # This separate collection is hidden in the tabletop file by default.
    # It can be enabled for eye-level shots without changing the original model.
    geom=np.load(CACHE/'landscape.npz')
    mesh=bpy.data.meshes.new('Hinterland')
    mesh.from_pydata((geom['v']*.001).tolist(),[],geom['f'].tolist())
    mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
    mat=bpy.data.materials.new('Distant mountains')
    mat.diffuse_color=(.32,.48,.6,1.)
    mesh.materials.append(mat)
    obj=bpy.data.objects.new('Hinterland',mesh)
    col.objects.link(obj)
    obj['source']='Copernicus GLO-30 N40+41 E115 · 76 m resampling'


def templates(col):
    parts={f'TreeFar{i}':spruce(i,False) for i in range(4)}
    parts.update({f'Tree{i}':spruce(i,True) for i in range(4)})
    parts.update({f'Rock{i}':stone(i) for i in range(3)})
    parts.update(Gondola=gondola(), Chair=chair(4,False), Bubble=chair(4),
                 Six=chair(6),Training=chair(2,False),Empty=chair(4,True,False),
                 EmptyOpen=chair(4,False,False),EmptySix=chair(6,True,False))
    parts.update(CabinInside=cabin_inside(),ChairInside=chair(4,False,viewer=True),
                 BubbleInside=chair(4,True,viewer=True),SixInside=chair(6,True,viewer=True))
    # One matched ski/snowboard pair per outfit. Order agrees with motion.ts.
    for i,prefix in enumerate(('Red','Gold','Blue','Mint','Board','Flame')):
        lower,upper=figure(i)
        parts['Legs'+str(i)]=lower
        parts['Upper'+str(i)]=upper
        parts[prefix+'Legs'],parts[prefix+'Upper']=figure(i,board=True)
    parts['AerialUpper']=figure(0,aerial=True)[1]
    return {key:part.bake(key,col) for key,part in parts.items()}


def export(scene):
    bpy.context.view_layer.update()
    result=bpy.ops.export_scene.gltf(filepath=str(CACHE/'raw.glb'),export_format='GLB',
        export_copyright='iskiing.me | Map © OpenStreetMap contributors | Copernicus WorldDEM-30',
        export_image_format='WEBP',export_image_quality=91,export_vertex_color='MATERIAL',
        export_animations=False,export_lights=False,export_cameras=False,export_yup=True,
        export_extras=True,export_texcoords=True,export_normals=True)
    assert 'FINISHED' in result


def lighting(scene,col):
    cm=bpy.data.cameras.new('Diorama lens')
    camera=bpy.data.objects.new('Camera • Yunding',cm)
    col.objects.link(camera)
    camera.location=(1.59,-6.7,4.68)
    target=Vector((.04,-.08,.254))
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
    cm.display_size=.12
    cm.lens=61
    cm.clip_start=.001
    cm.clip_end=90
    scene.camera=camera
    sun_data=bpy.data.lights.new('Winter sun','SUN')
    sun_data.energy=2.15
    sun_data.color=(1,.895,.774)
    sun_data.angle=.12
    sun=bpy.data.objects.new('Sun • 10:30',sun_data)
    col.objects.link(sun)
    sun.rotation_euler=Vector((.9,.63,-1.18)).to_track_quat('-Z','Y').to_euler()
    world=bpy.data.worlds.new('Cold alpine air')
    scene.world=world
    world.use_nodes=True
    bg=world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value=(.52,.69,.92,1.)
    bg.inputs[1].default_value=.82
    # A studio surface receives the actual shadow of the cut-out model.
    # It is hidden from the working viewport so the underside can be edited.
    floor=bpy.data.meshes.new('Studio sweep')
    floor.from_pydata([(-9,-9,-.013),(9,-9,-.013),(9,9,-.013),(-9,9,-.013)],[],[(0,1,2,3)])
    matte=bpy.data.materials.new('Glacier blue • matte')
    matte.use_nodes=True
    shader=matte.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(.46,.68,.86,1.)
    shader.inputs['Roughness'].default_value=.94
    floor.materials.append(matte)
    studio=bpy.data.objects.new('Backdrop • shadow receiver',floor)
    studio.hide_viewport=True
    studio.hide_select=True
    studio.visible_diffuse=False
    studio.visible_glossy=False
    col.objects.link(studio)
    # Camera-only sky gradient. Keep the winter fill independent of lens pitch.
    G=world.node_tree
    tex=G.nodes.new('ShaderNodeTexCoord')
    split=G.nodes.new('ShaderNodeSeparateXYZ')
    gradient=G.nodes.new('ShaderNodeValToRGB')
    gradient.color_ramp.elements[0].position=.0
    gradient.color_ramp.elements[0].color=(.85,1.12,1.35,1.)
    gradient.color_ramp.elements[1].position=.42
    gradient.color_ramp.elements[1].color=(.28,.57,.98,1.)
    cameraRay=G.nodes.new('ShaderNodeLightPath')
    sky=G.nodes.new('ShaderNodeMixRGB')
    sky.inputs[1].default_value=(.52,.69,.92,1.)
    for node,x,y in [(tex,-1110,40),(split,-935,40),(gradient,-756,40),(cameraRay,-730,480),(sky,-450,190)]:
        node.location=(x,y)
    G.links.new(tex.outputs['Generated'],split.inputs[0])
    sky_height=G.nodes.new('ShaderNodeMath')
    sky_height.operation='ABSOLUTE'
    tex.location.x-=210
    split.location.x-=210
    sky_height.location=(-930,40)
    G.links.new(split.outputs['Z'],sky_height.inputs[0])
    G.links.new(sky_height.outputs[0],gradient.inputs[0])
    G.links.new(gradient.outputs[0],sky.inputs[2])
    G.links.new(cameraRay.outputs['Is Camera Ray'],sky.inputs[0])
    G.links.new(sky.outputs[0],bg.inputs[0])
    scene.render.engine='CYCLES'
    scene.cycles.samples=16
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3
    scene.render.resolution_x=1800
    scene.render.resolution_y=1200
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.52
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D': continue
            space=area.spaces.active
            space.clip_start=.0005
            space.clip_end=200.
            space.overlay.show_overlays=False
            space.shading.type='SOLID'
            space.shading.color_type='VERTEX'
            space.shading.light='STUDIO'
            space.shading.show_cavity=True
            space.shading.cavity_type='WORLD'
            region=space.region_3d
            region.view_distance=5.35
            region.view_location=target
            region.view_rotation=camera.rotation_euler.to_quaternion()
            region.view_perspective='ORTHO'


def forest(protos,col):
    pop=np.load(CACHE/'populations.npy')
    for k in range(7):
        points=pop[pop[:,3]==k]
        if len(points)==0: continue
        name='Tree'+str(k) if k<4 else 'Rock'+str(k-4)
        geo=bpy.data.meshes.new('Grove '+name)
        geo.from_pydata((points[:,:3]*.001).tolist(),[],[])
        scales=np.c_[points[:,4]*points[:,6],points[:,4]*points[:,6],points[:,4]]
        rots=np.c_[np.zeros_like(scales[:,:2]),points[:,5]]
        for attr_name,attr_vec in [('width_height',scales),('bearing',rots)]:
            attr=geo.attributes.new(name=attr_name,type='FLOAT_VECTOR',domain='POINT')
            attr.data.foreach_set('vector',attr_vec.astype('f').ravel())
        obj=bpy.data.objects.new('Grove • '+name,geo)
        col.objects.link(obj)
        ng=bpy.data.node_groups.new('Scatter • '+name,'GeometryNodeTree')
        ng.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
        ng.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
        ngin=ng.nodes.new('NodeGroupInput')
        ngout=ng.nodes.new('NodeGroupOutput')
        ngin.location=(-500,200)
        ngout.location=(350,200)
        source=ng.nodes.new('GeometryNodeObjectInfo')
        source.inputs['Object'].default_value=protos[name]
        source.location=(-500,-50)
        inst=ng.nodes.new('GeometryNodeInstanceOnPoints')
        inst.location=(55,160)
        ng.links.new(ngin.outputs[0],inst.inputs['Points'])
        ng.links.new(source.outputs['Geometry'],inst.inputs['Instance'])
        for attr_name,socket,offset in [('width_height','Scale',-280),('bearing','Rotation',-100)]:
            attr=ng.nodes.new('GeometryNodeInputNamedAttribute')
            attr.data_type='FLOAT_VECTOR'
            attr.inputs['Name'].default_value=attr_name
            attr.location=(-223,offset)
            ng.links.new(attr.outputs['Attribute'],inst.inputs[socket])
        ng.links.new(inst.outputs['Instances'],ngout.inputs[0])
        mod=obj.modifiers.new(name='Scatter',type='NODES')
        mod.node_group=ng


def rig(scene,site,prototypes,col):
    """Editable cyclic lift guides and joint-level skier animation sampled from the web physics."""
    scene.render.fps=24
    scene.frame_end=1440
    scene.frame_preview_start=1
    scene.frame_preview_end=1440
    def curve(name,coords,loop=False):
        data=bpy.data.curves.new(name,'CURVE')
        data.dimensions='3D'
        data.path_duration=1440
        data.twist_mode='Z_UP'
        sp=data.splines.new('POLY')
        sp.points.add(len(coords)-1)
        co=np.c_[np.array(coords,dtype='f')*.001,np.ones(len(coords),dtype='f')]
        sp.points.foreach_set('co',co.ravel())
        sp.use_cyclic_u=loop
        obj=bpy.data.objects.new(name,data)
        col.objects.link(obj)
        obj.hide_render=True
        obj.hide_select=True
        return obj
    def moving(template,label,path,phase,duration):
        obj=bpy.data.objects.new(label,template.data)
        col.objects.link(obj)
        constraint=obj.constraints.new('FOLLOW_PATH')
        constraint.target=path
        constraint.use_fixed_location=True
        constraint.use_curve_follow=True
        constraint.forward_axis='FORWARD_Y'
        constraint.up_axis='UP_Z'
        d=constraint.driver_add('offset_factor').driver
        d.type='SCRIPTED'
        # Arithmetic only, evaluated by Blender's simple expression engine.
        d.expression=f'((frame-1) / {max(20,duration):.5f} + {phase:.6f}) % 1.0'
        # A gondola follows the rope's heading but hangs vertically under gravity.
        vertical=obj.constraints.new('LIMIT_ROTATION')
        vertical.use_limit_x=True
        vertical.use_limit_y=True
        vertical.owner_space='WORLD'
    for row in site['lifts']:
        pts=row['loop'][:-1]
        path=curve('Line '+row['id'],pts,True)
        duration=np.linalg.norm(np.diff(row['loop'],axis=0),axis=1).sum()/row['cabinSpeed']*24.
        for j in range(row['count']):
            proto='Gondola' if row['type']=='mixed' and j%2==0 else 'Six' if row['seats']==6 else 'Training' if row['seats']==2 else 'Bubble' if row['type']=='bubble' else 'Chair'
            moving(prototypes[proto],f"Line {row['id']} · {j+1:02d}",path,j/row['count'],duration)
    traces=collection('06a · 雪道中心线 / Paths')
    for row in site['routes']:
        ob=curve(row['id']+' · '+row['name'],row['points'])
        traces.objects.link(ob)
        col.objects.unlink(ob)
        ob.hide_select=False
        ob['id']=row['id']
        ob['level']=row['level']
        ob['source']=row['source']
        ob['model_length_m']=row['modelLength']
        ob['note']=row['note']
    traces.hide_render=True
    traces.hide_viewport=True

    # Indexed rows use absolute frame coordinates; each editable action has its
    # own full traversal duration and cycles without interpolating up the hill.
    records=json.loads((CACHE/'poses.json').read_text())
    samples=np.fromfile(CACHE/'poses.f32',dtype='<f4').reshape(-1,15)
    linear=bpy.types.Keyframe.bl_rna.properties['interpolation'].enum_items['LINEAR'].value
    def action_for(obj,frames,track):
        assert np.isfinite(track).all() and (np.diff(frames)>0).all()
        obj.rotation_mode='QUATERNION'
        action=bpy.data.actions.new('Run · '+obj.name)
        obj.animation_data_create()
        obj.animation_data.action=action
        for j in range(7):
            channel='location' if j<3 else 'rotation_quaternion'
            fc=action.fcurves.new(channel,index=j if j<3 else j-3)
            fc.keyframe_points.add(len(track))
            coords=np.stack((frames,track[:,j]),axis=1).astype('f')
            fc.keyframe_points.foreach_set('co',coords.ravel())
            fc.keyframe_points.foreach_set('interpolation',np.full(len(track),linear,dtype='i'))
            fc.update()
            fc.modifiers.new('CYCLES')
        if len(action.slots) and obj.animation_data.action_slot is None:
            obj.animation_data.action_slot=action.slots[0]

    for rec in records:
        track=samples[rec['offset']:rec['offset']+rec['rows']]
        for k,part in enumerate(('lower','upper')):
            label=f"{rec['id']} · {rec['n']:02d} · {rec[part]}"
            obj=bpy.data.objects.new(label,prototypes[rec[part]].data)
            col.objects.link(obj)
            action_for(obj,track[:,0],track[:,1+7*k:8+7*k])

    lenses=collection('07a · 跟拍镜头 / On the snow')
    for shot in json.loads((CACHE/'shots.json').read_text()):
        cam=bpy.data.cameras.new(shot['name'])
        cam.lens=36/(2*math.tan(math.pi/8)*1.5)
        cam.clip_start=.00015
        cam.clip_end=36
        cam.display_size=.005
        cam.shift_y=.021/1.5
        obj=bpy.data.objects.new('Camera • '+shot['name'],cam)
        lenses.objects.link(obj)
        obj['subject']=shot['subject']
        track=np.asarray(shot['frames'],dtype='f')
        action_for(obj,track[:,0],track[:,1:])
    print(f'Blender motion: {len(records)} riders, {len(samples)} joint samples')
    scene.frame_set(1)


def reel(scene,outer):
    """A separate edit of the very same objects. The primary scene stays free
    for orbiting and for selecting one camera without the markers taking over."""
    cameras={o.name.split(' • ')[1].split(' · ')[0]:o for o in scene.objects if o.type=='CAMERA'}
    cut=scene.copy()
    cut.name='云顶展播 · 60 秒'
    cut.use_fake_user=True
    cut.use_audio=False
    # Animate only the wide camera of the cut. It turns at the same speed
    # on the last and first frame so repeated playback has no visible seam.
    pivot=bpy.data.objects.new('展播环绕轴',None)
    pivot.location=(.04,-.08,.254)
    pivot.empty_display_size=.05
    cut.collection.objects.link(pivot)
    wide=cameras['Yunding'].copy()
    wide.name='Camera • Yunding · 展播环绕'
    wide.parent=pivot
    wide.location-=pivot.location
    cut.collection.objects.link(wide)
    driver=pivot.driver_add('rotation_euler',2).driver
    driver.type='SCRIPTED'
    driver.expression='0.001875 * ((frame + 71) % 1440 - 72)'
    cameras['Yunding']=wide
    edit=json.loads((ROOT/'atelier/data/yunding/reel.json').read_text(encoding='utf-8'))
    for frame,key,name in edit:
        marker=cut.timeline_markers.new(name,frame=frame)
        marker.camera=cameras[key]
    # The wide shot shows the freestanding diorama. At snow level a second
    # object sharing the original distant-mountain mesh supplies the horizon.
    ridge=bpy.data.objects.new('展播远山',outer.objects['Hinterland'].data)
    cut.collection.objects.link(ridge)
    for flag in ('hide_render','hide_viewport'):
        setattr(ridge,flag,True)
        d=ridge.driver_add(flag).driver
        d.type='SCRIPTED'
        d.expression='frame < 67 or frame >= 1369'
    cut.camera=cameras['Yunding']
    cut.frame_set(1)
    print('60s edit:',len(edit),'cuts ·',len(cut.objects),'objects')


def main():
    start=time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.name='崇礼云顶 · 1∶1000'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    scene.unit_settings.scale_length=1
    site=json.loads((CACHE/'scene.json').read_text())
    terrain(collection('01 · 山体与雪面'))
    village(site,collection('02 · 金花阁与山脚建筑'))
    carriers(site,collection('03 · 索道与魔毯'))
    courses(site,collection('04 · 雪道与竞技设施'))
    outer=collection('09 · 远山 / Close-up backdrop')
    hinterland(outer)
    source=collection('08 · 原型库 / Assets')
    protos=templates(source)
    if '--author-only' not in sys.argv:
        export(scene)
    if '--web-only' in sys.argv: return
    forest(protos,collection('05 · 林带与山石'))
    rig(scene,site,protos,collection('06 · 滑手与吊具 / Motion'))
    groom()
    lighting(scene,collection('07 · 展示镜头与灯光'))
    outer.hide_render=True
    outer.hide_viewport=True
    source.hide_render=True
    source.hide_viewport=True
    reel(scene,outer)
    bpy.context.preferences.filepaths.save_version=0
    for f in ['docs/命题与验收.md','docs/数据与来源.md','docs/Blender.md']:
        if (ROOT/f).exists():
            text=bpy.data.texts.new(Path(f).name)
            text.write((ROOT/f).read_text())
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Yunding-1000.blend'),compress=True)
    print(f"Blender scene complete in {time.time()-start:.1f}s",flush=True)


if __name__=='__main__': main()
