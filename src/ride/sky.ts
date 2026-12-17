import {
  BackSide, Color, DataTexture, Mesh, NearestFilter, RepeatWrapping, ShaderMaterial, SphereGeometry, Vector3,
  type Scene,
} from 'three'
import type { TimeOfDay } from '../scene/world'

/** Tileable, seeded four-corner samples. A bilinear value-noise lookup
 * needs one nearest-neighbour fetch, even on small mobile GPUs. */
function atmosphereSeed() {
  const values=new Uint8Array(256*256), texels=new Uint8Array(256*256*4)
  let seed=0x2e113b
  for (let i=0;i<values.length;i++) {
    seed=Math.imul(seed,1664525)+1013904223>>>0
    values[i]=seed>>>24
  }
  for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
    const offset=y*256+x
    const right=(x+1)&255,up=((y+1)&255)*256
    texels[offset*4]=values[offset]
    texels[offset*4+1]=values[y*256+right]
    texels[offset*4+2]=values[up+x]
    texels[offset*4+3]=values[up+right]
  }
  const texture=new DataTexture(texels,256,256)
  texture.minFilter=texture.magFilter=NearestFilter
  texture.wrapS=texture.wrapT=RepeatWrapping
  texture.needsUpdate=true
  return texture
}

const skies={
  day:[0x2876ba,0xc8e5fa,0xfafdff,0x9dbada,0xffeac4,.54],
  sunset:[0x416fa8,0xffc49c,0xffe0b9,0xb7858a,0xffb364,.105],
  night:[0x031229,0x385787,0x406099,0x1f3863,0xadcbff,.33],
}

/** The dome follows camera orientation rather than world coordinates.
 * Its palette converges to each terrain fog at the horizon. */
export class SkiSky {
  private readonly uniforms={
    seed:{value:atmosphereSeed()}, zenith:{value:new Color()}, horizon:{value:new Color()},
    cloud:{value:new Color()}, shade:{value:new Color()}, sun:{value:new Color()},
    source:{value:new Vector3()}, clock:{value:0}, dark:{value:0}, overcast:{value:0},
  }
  private current?:TimeOfDay
  constructor(scene:Scene) {
    const existing=scene.userData.skiSky
    if (existing instanceof SkiSky) return existing
    scene.userData.skiSky=this
    const material=new ShaderMaterial({
      uniforms:this.uniforms,depthWrite:false,side:BackSide,toneMapped:false,
      vertexShader:`
        varying vec3 direction;
        void main() {
          direction=position;
          vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position=clip.xyww;
        }`,
      fragmentShader:`
        varying vec3 direction;
        uniform sampler2D seed;
        uniform vec3 zenith,horizon,cloud,shade,sun,source;
        uniform float clock,dark,overcast;
        float valueAt(vec2 st) {
          vec2 f=fract(st);
          f=f*f*(3.-2.*f);
          vec4 cell=texture2D(seed,(floor(st)+.5)/256.);
          return mix(mix(cell.x,cell.y,f.x),mix(cell.z,cell.w,f.x),f.y);
        }
        float vapour(vec2 uv){
          mat2 bend=mat2(1.72,1.21,-1.21,1.72);
          float c=.53*valueAt(uv);
          uv=bend*uv;
          c+=.26*valueAt(uv);
          uv=bend*uv;
          c+=.14*valueAt(uv);
          return c+.07*valueAt(bend*uv);
        }
        void main() {
          vec3 ray=normalize(direction);
          float h=max(ray.y,0.);
          float elevation=1.-exp(-3.95*h);
          float toward=max(0.,dot(ray,source));
          vec3 light=mix(horizon,zenith,elevation);
          float glow=pow(toward,16.);
          light+=sun*(.29*glow+.34*pow(toward,160.))*(1.-.7*overcast);
          if (dark>.8) {
            vec2 p=ray.xz/(ray.y+1.15)*264.;
            vec4 star=texture2D(seed,(floor(p)+.5)/256.);
            float spark=(1.-smoothstep(.03,.24,length(fract(p)-star.gb)))*step(.983,star.r);
            light+=vec3(.9,.958,1.)*spark*smoothstep(.04,.4,h);
          }
          float disc=1.-smoothstep(.015,.018,length(ray-source));
          light+=sun*disc*1.25;
          if (h>.01) {
            vec2 w=ray.xz/(.11+h)*vec2(1.44,2.69)+vec2(1.-clock*.0053,24.);
            float field=vapour(w);
            float mass=smoothstep(.49-.18*overcast,.76,field)*smoothstep(.012,.145,h);
            vec3 colour=mix(cloud,shade,smoothstep(.52,.93,field)*.61);
            colour+=sun*glow*.29;
            light=mix(light,colour,mass*(.77+.17*overcast));
          }
          gl_FragColor=vec4(light,1.);
          #include <colorspace_fragment>
        }`,
    })
    const sky=new Mesh(new SphereGeometry(100,40,24),material)
    sky.frustumCulled=false
    sky.renderOrder=8
    sky.name='Alpine sky'
    scene.add(sky)
  }
  update(day:TimeOfDay,snow:boolean,time:number) {
    const u=this.uniforms
    if (day!==this.current) {
      this.current=day
      const [zenith,edge,light,shadow,sun,h]=skies[day]
      u.zenith.value.setHex(zenith)
      u.horizon.value.setHex(edge)
      u.cloud.value.setHex(light)
      u.shade.value.setHex(shadow)
      u.sun.value.setHex(sun)
      u.source.value.set(-.9,h,.63).normalize()
      u.dark.value=day==='night'?1:0
    }
    u.overcast.value=snow?1:0
    u.clock.value=time
  }
}
