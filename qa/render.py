"""Offline Cycles rendering for the independent 60-second cut in the .blend.
Set NATIVE_DIR to a new scratch folder. Frames are atomically saved so rendering
can be resumed after interruption. Never saves modified Blender preferences.
"""
from pathlib import Path
import os
import time
import bpy

out=Path(os.environ['NATIVE_DIR']).expanduser().resolve()
out.mkdir(parents=True,exist_ok=True)
clip=bpy.data.scenes['云顶展播 · 60 秒']
bpy.context.window.scene=clip
setting=clip.render
setting.use_persistent_data=True
setting.image_settings.file_format='PNG'
setting.image_settings.color_mode='RGB'
setting.image_settings.compression=15
setting.resolution_x=int(os.environ.get('NATIVE_WIDTH','1620'))
setting.resolution_y=setting.resolution_x*2//3
setting.resolution_percentage=100
setting.use_motion_blur=bool(int(os.environ.get('NATIVE_BLUR','0')))
if setting.use_motion_blur:setting.motion_blur_shutter=.19
clip.cycles.samples=int(os.environ.get('NATIVE_SAMPLES','12'))
clip.cycles.use_denoising=True
clip.cycles.use_adaptive_sampling=False

device=os.getenv('NATIVE_DEVICE','CPU')
if device!='CPU':
    p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type=device
    p.refresh_devices()
    for d in p.devices:d.use=d.type==device
    assert any(d.use for d in p.devices),device+' unavailable'
    clip.cycles.device='GPU'
else:clip.cycles.device='CPU'

requested=os.getenv('NATIVE_FRAMES')
frames=[int(t) for t in requested.split(',')] if requested else range(clip.frame_start,clip.frame_end+1)
print('Cycles',device,setting.resolution_x,setting.resolution_y,clip.cycles.samples,'samples')
for frame in frames:
    assert clip.frame_start<=frame<=clip.frame_end
    path=out/('f%04d.png'%frame)
    if path.is_file():continue
    ts=time.time()
    clip.frame_set(frame)
    tmp=out/('work%04d.png'%frame)
    setting.filepath=str(tmp)
    result=bpy.ops.render.render(scene=clip.name,write_still=True)
    assert 'FINISHED' in result and tmp.stat().st_size>1000
    tmp.replace(path)
    print('FRAME',frame,clip.camera.name,round(time.time()-ts,3),'seconds',flush=True)
