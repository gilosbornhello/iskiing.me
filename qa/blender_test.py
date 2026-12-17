"""Validate the saved file in another Blender process with auto-execution disabled."""
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from pathlib import Path
from math import isfinite
import os

scene=bpy.context.scene
objects=scene.objects
shots={o.name.split(' • ')[1].split(' · ')[0]:o for o in objects if o.type=='CAMERA' and 'subject' in o}
chairs=[o for o in objects if o.constraints.get('Follow Path')]
legs=[o for o in objects if ' · ' in o.name and 'Legs' in o.name]
bodies=[o for o in objects if ' · ' in o.name and 'Upper' in o.name]
guides=[o for o in objects if o.type=='CURVE' and 'id' in o]
assert scene.camera.name=='Camera • Yunding'
assert len(bpy.data.scenes)==2 and len(scene.timeline_markers)==0
edit=bpy.data.scenes['云顶展播 · 60 秒']
assert edit.objects['Snowfield']==scene.objects['Snowfield']
assert edit.objects['展播远山'].data==scene.objects['Hinterland'].data
assert len(edit.timeline_markers)==11
bpy.context.window.scene=edit
for frame,key in [(1,'Yunding'),(67,'L1'),(205,'1A'),(349,'HP'),(432,'PGS'),
                  (614,'SS'),(845,'AE'),(991,'SX'),(1211,'MO'),(1257,'SBX'),(1370,'Yunding')]:
    edit.frame_set(frame)
    assert edit.camera.name.split(' • ')[1].split(' · ')[0]==key, (frame,edit.camera)
    proxy=edit.objects['展播远山'].evaluated_get(bpy.context.evaluated_depsgraph_get())
    assert proxy.hide_render==proxy.hide_viewport==(key=='Yunding'),frame
edit.frame_set(1)
bpy.context.window.scene=scene
print('Automatic cut verified. All nine close-ups and both overview markers.')
assert scene.unit_settings.system=='METRIC' and scene.unit_settings.scale_length==1
assert objects['Snowfield']['model_scale']==.001
assert len(objects['Snowfield'].data.polygons)>180000
assert .46 < objects['Snowfield'].dimensions.z < .5
assert len(legs)==len(bodies)==199
assert len(guides)==40 and len(chairs)==334 and len(shots)==9
assert len(objects)==888
for i,deck in enumerate(('Red','Gold','Blue','Mint','Board','Flame')):
    assert all(part in objects for part in (deck+'Legs',deck+'Upper',f'Legs{i}',f'Upper{i}'))
    assert abs(objects[deck+'Legs'].dimensions.y-.00152)<.00001
for proto in ("CabinInside","ChairInside","BubbleInside","SixInside"):
    assert proto in objects and len(objects[proto].data.polygons)>100
assert len(bpy.data.actions)==407
for name in ('命题与验收.md','数据与来源.md','Blender.md'):
    material=Path(__file__).resolve().parents[1]/'docs'/name
    assert bpy.data.texts[name].as_string().strip()==material.read_text(encoding='utf-8').strip(),name
print('Embedded project brief, references and editing guide verified.')
assert all(i.packed_file for i in bpy.data.images if i.source=='FILE')
assert all(len(a.fcurves)==7 and all(fc.modifiers[0].type=='CYCLES' for fc in a.fcurves) for a in bpy.data.actions)
print('Native scene:',len(objects),'objects,',len(bpy.data.actions),'actions,',len(guides),'course guides')
reference={}
ranges={key:[1,1,0,0] for key in shots}
for frame in [1,2,10,60,90,105,301,499,622,773,801,911,1220,1439,1440]:
    scene.frame_set(frame)
    for obj in chairs:
        up=obj.matrix_world.to_3x3().col[2]
        assert (up-Vector((0,0,1))).length < .0001, (obj.name,up)
    for obj in [*legs,*bodies,*chairs]:
        m=obj.matrix_world
        p=m.translation
        assert all(isfinite(v) for v in p) and abs(m.to_3x3().determinant()-1)<.0001,(obj.name,m)
        if frame==1:
            reference[obj.name]=p.copy()
        if frame==60:
            assert (reference[obj.name]-p).length>.001, (obj.name,p,'stationary')
    for key,cam in shots.items():
        subject=objects[cam['subject']]
        v=world_to_camera_view(scene,cam,subject.matrix_world.translation)
        x,y,z=v
        r=ranges[key]
        r[:]=[min(x,r[0]),min(y,r[1]),max(x,r[2]),max(y,r[3])]
        assert z>0 and .03<x<.97 and .03<y<.97,(frame,cam.name,x,y,z)
for name,box in ranges.items():
    print(name,'projection samples',*[round(v,3) for v in box])
print('Saved model verified with embedded scripts disabled.',flush=True)

# Optional render smoke test. Settings below are not saved to the authored file.
if os.environ.get('BLENDER_STILLS'):
    dst=Path(os.environ['BLENDER_STILLS'])
    dst.mkdir(parents=True,exist_ok=True)
    scene.cycles.samples=6
    scene.render.resolution_percentage=45
    for key,frame in [('all',1),('HP',349),('SS',614),('1A',205),('L1',120),('PGS',432),('AE',845),('MO',1211),('SX',991),('SBX',1257)]:
        if key in shots:
            scene.camera=shots[key]
            next(c for c in scene.collection.children if c.name.startswith('09 ')).hide_render=False
        scene.frame_set(frame)
        scene.render.filepath=str(dst/('blend-'+key+'.png'))
        bpy.ops.render.render(write_still=True)
