"""A quiet, fully synthetic 48 kHz stereo ambience for the optional 60 s preview.
No recordings, speech, stock music, system audio or external sample libraries.
"""
import json
from pathlib import Path
import sys
import wave
import numpy as np
from scipy.signal import butter,sosfilt

base=Path(sys.argv[1])
edit=json.loads((base/'sound.json').read_text(encoding='utf-8'))
fs=48000
frames=60*fs
rng=np.random.default_rng(2212)
mix=np.zeros((frames,2),dtype='f')
tau=2*np.pi

def band(n,limits):
    clean=sosfilt(butter(3,limits,fs=fs,btype='bandpass',output='sos'),rng.standard_normal(n))
    return clean/max(1.e-5,np.std(clean))

def ramp(x):
    x=np.clip(x,0,1)
    return x*x*(3-2*x)

def at(t,duration):
    start=round(t*fs)
    end=min(frames,start+round(duration*fs))
    return mix[start:end],np.arange(end-start)/fs

def chime(when,pitch,pan,volume):
    dst,t=at(when,3.8)
    rings=np.zeros_like(t)
    for ratio,amp,fall in [(1.,.65,1.6),(2.016,.19,1.25),(2.714,.055,2.6),(4.89,.026,4.2)]:
        rings+=amp*np.sin(tau*(pitch*ratio)*t)*np.exp(-fall*t)
    rings*=volume*ramp(t/.014)*ramp((3.7-t)/.5)
    dst[:,0]+=rings*(1-pan*.55)
    dst[:,1]+=rings*(1+pan*.55)

# Low, airy crosswind, slowly drifting from side to side.
t=np.arange(frames)/fs
wind=.51*band(frames,[108,411])+.17*band(frames,[480,1010])
for c in [0,1]:
    breeze=.97+.28*np.sin(tau*.067*t+.49*c)+.15*np.sin(tau*.159*t-.65*c)
    mix[:,c]=(.009+.012*breeze)*(wind+.37*band(frames,[116,537])+.067*band(frames,[880,1790]))
chime(.45,659.255,-.3,.064)
chime(.97,987.767,.4,.042)
chime(56.51,987.767,.41,.044)
chime(57.02,659.255,-.36,.045)

# The same sampled edge pressure, landings and pulley positions drive
# the browser. Interpolate each control at 48 kHz for the offline films.
for cue in edit['cues']:
    duration=cue['duration']
    dst,u=at(cue['time'],duration)
    length=len(u)
    trace=np.array(cue['trace'])
    stamps=np.arange(len(trace))/edit['hz']
    edge,landing,pan,speed,drive,pulley=[np.interp(u,stamps,a) for a in trace.T]
    fade=.17 if edit['native'] else .32
    env=ramp(u/fade)*ramp((duration-u)/fade)
    if cue['path'].startswith('L'):
        rollers=band(length,[155,412])
        belt=band(length,[70,191])
        for channel in (0,1):
            spin=np.sin(tau*(88.45+.17*channel)*u)+.28*np.sin(tau*176.9*u)
            texture=.19*spin+.59*belt+.19*band(length,[75,204])+.092*band(length,[392,776])
            weight=.92+.13*np.sin(tau*.51*u+channel*.32)
            dst[:,channel]+=.025*drive*env*weight*texture
            dst[:,channel]+=.047*pulley*env*(.89*rollers+.17*band(length,[390,860]))
        continue
    swish=band(length,[500,1700])
    hit=band(length,[90,389])
    wash=band(length,[204,601])
    near=1.18 if cue['eye'] else 1
    for channel in (0,1):
        ice=.82*swish+.32*band(length,[2200,6570])+.51*band(length,[132,709])
        snow=edge*ice*(1.+(2*channel-1)*pan*.62)*near
        impact=landing*(1.61*hit+.68*ice)
        dst[:,channel]+=.044*env*(snow+impact+.16*wash*speed)

mix*=ramp(t[:,None]/.53)*ramp((60-t[:,None])/1.1)
mix*=.77/max(.01,np.max(np.abs(mix)))
with wave.open(str(base/'alpine.wav'),'wb') as out:
    out.setnchannels(2)
    out.setsampwidth(2)
    out.setframerate(fs)
    out.writeframes(np.rint(mix*32767).astype('<i2').tobytes())
print('Synthesised ambience',round(20*np.log10(np.sqrt(np.mean(mix*mix))),1),'dBFS RMS')
