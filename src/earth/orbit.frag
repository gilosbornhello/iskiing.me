#version 300 es
precision highp float;
uniform vec2 resolution,center,angles;
uniform float radius,drift,nightAmount;
uniform sampler2D earth,lamps,vapour;
out vec4 fragment;
const float PI=3.14159265358979;

void main(){
  vec2 px=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y);
  vec2 local=(px-center)/radius*vec2(1.,-1.);
  float r=length(local);
  vec2 sun=normalize(vec2(-.65,.76));
  vec2 delta=local-sun*1.004;
  float s=length(delta);
  float gleam=exp(-2.4*s);
  float air=abs(1.-r);
  vec3 sky=vec3(.024,.086,.26)*exp(-air*3.6);
  sky+=vec3(.015,.19,.61)*exp(-air*12.);
  sky+=vec3(.12,.56,1.)*exp(-air*69.);
  sky+=vec3(.35,.76,1.)*exp(-air*241.);
  sky*=.42+.64*max(local.y,0.)+gleam*.41;
  sky+=vec3(.67,.192,.082)*exp(-3.08*s);
  sky+=vec3(1.,.34,.06)*exp(-s*10.);
  if(r<1.){
    vec3 n=vec3(local,sqrt(max(0.,1.-dot(local,local))));
    float sl=sin(angles.y),cl=cos(angles.y);
    float meridian=n.z*cl-n.y*sl;
    vec2 uv=vec2(fract(.5+(atan(n.x,meridian)+angles.x)/(2.*PI)),.5-asin(clamp(n.z*sl+n.y*cl,-1.,1.))/PI);
    vec2 cloudUV=vec2(fract(uv.x+drift),uv.y);
    vec3 b=texture(earth,uv).rgb;
    vec3 a=texture(lamps,uv).rgb;
    float c=texture(vapour,cloudUV).r;
    float shadow=texture(vapour,cloudUV+vec2(-.0013,-.0018)).r;
    vec3 light=normalize(vec3(-.66,.72,-.018-nightAmount*.58));
    float lum=dot(light,n);
    float dawn=smoothstep(-.27,.34,lum);
    float sea=smoothstep(.043,.12,b.b-b.r)*(1.-smoothstep(.26,.39,b.g));
    vec3 ocean=vec3(.024,.125,.302)+b*vec3(.48,.62,.91);
    vec3 ground=mix(vec3(.035,.08,.145)+b*vec3(.91,1.,1.07),ocean,sea);
    float shade=mix(1.,.74,shadow);
    vec3 polar=mix(ground*shade,vec3(.97,.974,1.),clamp(pow(c,1.17)*.8,0.,1.));
    float altitude=.45+.47*sqrt(max(0.,lum));
    vec3 noon=polar*altitude;
    float fres=1.-n.z;
    float spec=pow(max(0.,dot(reflect(-light,n),vec3(0.,0.,1.))),28.);
    noon+=sea*spec*(1.-c)*vec3(.37,.58,.69);
    vec3 lights=max(a-vec3(.12,.11,.167),0.)*vec3(1.82,1.27,.53);
    vec3 midnight=vec3(.004,.016,.045)+polar*vec3(.08,.119,.20)+lights*(1.-.54*c);
    vec3 globe=mix(midnight,noon,dawn)+lights*dawn*(1.-smoothstep(-.13,.28,lum))*.56;
    globe+=vec3(.094,.21,.41)*(pow(fres,2.0)+.075)*(.61+.39*dawn);
    globe+=vec3(.18,.31,.61)*pow(fres,6.)+vec3(.45,.68,.92)*pow(fres,22.);
    globe+=vec3(1.,.56,.24)*(.09+.44*fres)*exp(-s*6.2);
    sky=mix(globe,sky,smoothstep(1.-1.65/radius,1.,r));
  }
  sky+=vec3(1.,.72,.42)*(.38*exp(-s*40.)+1.07*exp(-s*s*2150.));
  sky+=vec3(1.,.51,.24)*.5*exp(-abs(delta.y)*470.-abs(delta.x)*7.);
  sky+=vec3(.70,.51,.63)*.10*exp(-abs(delta.y)*90.-abs(delta.x)*3.);
  float alpha=r<1.?1.:clamp(max(max(sky.r,sky.g),sky.b)*1.3,0.,1.);
  fragment=vec4(sky,alpha);
}
