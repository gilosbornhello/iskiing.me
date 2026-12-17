"""Decode all frames and both channels of the finished films without playing audio."""
from pathlib import Path
from itertools import groupby
import json
import subprocess as sp
import sys
import numpy as np


def decode(path,*options):
    return sp.check_output(["ffmpeg","-nostdin","-hide_banner","-v","error","-xerror","-threads","3",
                            "-i",str(path),*options,"pipe:1"])


def test(path):
    meta=json.loads(sp.check_output(["ffprobe","-v","error","-show_chapters","-show_streams",
                                      "-print_format","json",str(path)]))
    video=next(x for x in meta["streams"] if x["codec_type"]=="video")
    frames=int(video["nb_frames"])
    fps=frames//60
    native=fps==24
    assert frames in (1440,1800)
    w,h=216,144 if native else 122
    raw=decode(path,"-map","0:v:0","-an","-vf",f"scale={w}:{h}:flags=area,format=gray",
               "-threads","2","-f","rawvideo")
    assert len(raw)==frames*w*h,(len(raw),frames*w*h)
    scene=np.frombuffer(raw,np.uint8).reshape((frames,h*w))
    contrast=np.std(scene,axis=1)
    light=scene.mean(axis=1)
    # The two web edits end with the deliberate 18-frame fade in film.mjs.
    body=frames if native else frames-18
    print("min luma",light.min(),"frame",light.argmin(),"min contrast",contrast.min(),"frame",contrast.argmin())
    if not native:
        assert light[-1]<.15*light[body] and np.all(np.diff(light[body:])<.4),"Unexpected fade"
    assert contrast[:body].min()>1.8 and light[:body].min()>5 and light.max()<252,"Unexpected flat or blank frame"
    changes=np.array([np.mean(np.abs(frame.astype(np.int16)-scene[n-1])) for n,frame in enumerate(scene)])
    hold=max([sum(1 for _ in group) for same,group in groupby(changes[1:]<.014) if same] or [0])
    assert hold<fps//2,f"Possible freeze for {hold} frames"
    starts=[int(round(float(i["start_time"])*fps)) for i in meta["chapters"]]
    assert starts[0]==0
    other=np.delete(changes,starts)
    if native:
        # The opening and closing shot use the same moving wide camera.
        assert changes[0]<max(3,4*max(changes[1:7])),"Unexpected wide-angle loop seam"
        story=Path(__file__).resolve().parents[1]/"atelier/data/yunding/reel.json"
        expected=[n-1 for n,_,_ in json.loads(story.read_text(encoding="utf-8"))]
        assert starts==expected,("Chapter positions differ from Blender markers",starts,expected)
        # A close, moving fence at take-off can change more pixels than a cut
        # between two snowfields. Detect isolated changes relative to either
        # side instead, including across the join of this looping film.
        nearby=np.stack([np.roll(changes,k) for k in range(-4,5) if k])
        baseline=np.median(nearby,axis=0)
        abrupt=np.flatnonzero(changes>np.maximum(3,3*baseline)).tolist()
        assert abrupt==starts[1:],("Review jump cuts",abrupt,starts[1:])
        print("Cuts at Blender frames",[i+1 for i in abrupt])
    print(path.name,frames,"frames, mean luma range",round(light.min(),1),round(light.max(),1),
          "min contrast",round(contrast.min(),1),"longest hold",hold,
          "peak inside shot",round(other.max(),2),"loop change",round(changes[0],2))
    samples=decode(path,"-map","0:a:0","-vn","-ac","2","-ar","48000","-f","f32le")
    audio=np.frombuffer(samples,dtype="<f4").reshape((-1,2))
    assert 48000*60<=len(audio)<=48000*60+1024,len(audio)
    audio=audio[:48000*60]
    assert np.isfinite(audio).all()
    peak=float(np.abs(audio).max())
    rms=20*np.log10(np.sqrt(np.mean(audio**2,axis=0)))
    assert .12<peak<.999 and np.all((-46<rms)&(rms<-10)),(peak,rms)
    assert max(abs(audio[0]).max(),abs(audio[-1]).max())<.02
    assert float(np.std(audio[:,0]-audio[:,1]))>.001
    print("PCM 48 kHz 2 channels, peak",round(peak,4),"RMS dBFS",rms.round(2))


if __name__=="__main__":
    files=sys.argv[1:] or ["docs/云顶微缩雪场.mp4","release/云顶一分钟.mp4","release/云顶Blender展播.mp4"]
    for f in files:
        test(Path(f))
