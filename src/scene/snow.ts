import type { MeshLambertMaterial,Texture } from 'three'

/**
 * Small-scale wind ripples and compression lines. World-space shading is stable
 * when the camera moves. Fade frequencies above the screen's sampling limit.
 */
export function groom(material:MeshLambertMaterial,night:{value:number},lighting:Texture) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.uNight=night
    shader.uniforms.uLampMap={value:lighting}
    shader.vertexShader='varying vec3 snowPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n snowPoint=position;')
    shader.fragmentShader=`
    varying vec3 snowPoint;
    uniform float uNight;
    uniform sampler2D uLampMap;
    float crystal(vec2 uv){
      vec3 p=fract(vec3(uv.xyx)*vec3(.1031,.11369,.13787));
      p+=dot(p,p.yzx+19.19);
      return fract((p.x+p.y)*p.z);
    }
    float windpack(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(crystal(i),crystal(i+vec2(1.,0.)),f.x),
        mix(crystal(i+vec2(0.,1.)),crystal(i+1.),f.x),f.y);
    }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rangeToEye=length(vViewPosition);
      vec2 uv=snowPoint.xz;
      float fine=1.-smoothstep(42.,289.,rangeToEye);
      float close=1.-smoothstep(170.,1500.,rangeToEye);
      // Preserve detail when the sun is directly behind the observer.
      vec3 cap=vec3(.86,.91,.97);
      vec3 overflow=max(vec3(0.),outgoingLight-cap);
      outgoingLight -= overflow*.79;
      outgoingLight*=mix(vec3(1.),vec3(.89,.96,1.002),close);
      float bank=windpack(uv*.026);
      float haze=(bank-.52)*.077;
      vec2 across=mat2(.883,.47,-.47,.883)*uv;
      float footprint=fwidth(across.x);
      if(close>.001){
        float drift=windpack(uv*.26);
        haze+=close*((drift-.5)*.051+(windpack(across*vec2(1.5,.27))-.5)*.037);
        if(fine>.001){
          float x=across.x+windpack(uv*.068)*.26;
          float lane=abs(fract(x*.226)-.5);
          float cord=(sin(x*43.)*.6+sin(x*86.)*.3);
          float aa=1.-smoothstep(.018,.077,footprint);
          float grooved=cord*.055*aa;
          float seam=(1.-smoothstep(0.,.023+footprint*.18,lane))*.066;
          haze+=fine*(grooved-seam+(windpack(uv*18.3)-.5)*.037);
        }
      }
      outgoingLight *= (1.+haze);
      float artificial=texture2D(uLampMap,vec2(.5+uv.x/3840.,.5-uv.y/3200.)).r;
      outgoingLight += vec3(.027,.046,.083)*uNight*close;
      outgoingLight += vec3(.438,.397,.284)*artificial*uNight*uNight*(1.+haze)*diffuseColor.rgb;
      #include <opaque_fragment>`)
  }
}
