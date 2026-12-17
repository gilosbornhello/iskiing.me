"""7A aerial stadium profile. Dimensions in ground metres, angles in degrees.

In-run, lip-to-knoll distances, pitches and landing face use the 2022 event
record. Circular blends, run-out and arrangement are reconstructed. The entry
and the whole transition together are 72 m with a 27 m change in elevation.
"""
import math
import numpy as np

PITCH = math.radians(27.)
HILL = math.radians(37.)
RADIUS = (27-72*math.sin(PITCH))/(1-math.cos(PITCH)-PITCH*math.sin(PITCH))
STRAIGHT = (72-RADIUS*PITCH)*math.cos(PITCH)
IN_RUN = STRAIGHT+RADIUS*math.sin(PITCH)
KNOLL = IN_RUN+22
TOE = KNOLL+30*math.cos(HILL)
FLAT = TOE+20*math.sin(HILL)
END = FLAT+30
FALL = 30*math.sin(HILL)+20*(1-math.cos(HILL))

# Number, lateral displacement, distance to knoll, height, pitch, footprint.
KICKERS = [(2,-4.0,6.50,3.40,66,6.5), (3,-1.55,6.50,3.40,66,6.5),
           (4,1.55,8.,4.10,71,7.5), (5,4.0,8.,4.10,71,7.5)]
ACTIVE = KICKERS[0]
LIP = KNOLL-ACTIVE[2]
FLIGHT = 20.
VX = math.sqrt(4.905*FLIGHT**2/(FLIGHT*math.tan(math.radians(ACTIVE[4]))
                              +ACTIVE[3]+(FLIGHT-ACTIVE[2])*math.tan(HILL)))


def profile(x):
    """Longitudinal profile relative to the level table."""
    t=np.clip(x-TOE,0,FLAT-TOE)
    finish=-FALL+20-np.sqrt(400-(FLAT-TOE-t)**2)
    lower=np.where(x<TOE,-np.maximum(x-KNOLL,0)*math.tan(HILL),finish)
    upper=RADIUS-np.sqrt(np.maximum(0.,RADIUS**2-np.clip(IN_RUN-x,0,IN_RUN-STRAIGHT)**2))
    return np.where(x<STRAIGHT,27.-x*math.tan(PITCH),upper+lower)


def lip(x,y):
    """Smooth take-off meeting the given tangent, with a steep back and shoulders."""
    out=np.zeros_like(x)
    gate=(x>KNOLL-16)&(x<KNOLL-5)&(np.abs(y)<8)
    a,b=x[gate],y[gate]
    z=out[gate]
    for _,offset,dist,height,angle,run in KICKERS:
        u=a-KNOLL+dist
        t=np.clip(1.+u/run,0,1)
        power=(math.tan(math.radians(angle))*run/height-1.2)/.40
        longitudinal=height*(.60*t**2+.40*t**power)*np.clip(1-(u-.125)/.62,0,1)
        z+=longitudinal*np.clip((1.18-np.abs(b-offset))/.26,0,1)
    out[gate]=z
    return out


def grid():
    """Insert close-spaced lip and sidewall vertices in the single terrain skin."""
    along=np.unique(np.round(np.r_[np.arange(KNOLL-17,KNOLL-8.2,.32),
                       KNOLL-8+np.arange(-1,13)*.125,KNOLL-6.5+np.arange(1,7)*.125,
                       KNOLL-4.75],4))
    across=np.r_[-6.1,*[k[1]+np.array([-1.18,-.92,0,.92,1.18]) for k in KICKERS],6.1]
    a,b=np.meshgrid(along,across)
    # Preserve the break into the landing face outside the four blocks.
    u,v=np.meshgrid([KNOLL-1.5,KNOLL,KNOLL+1.5,TOE-1.5,TOE,TOE+1.5],np.linspace(-10,10,15))
    return np.r_[a.ravel(),u.ravel()],np.r_[b.ravel(),v.ravel()]
