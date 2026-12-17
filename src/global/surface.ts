import {
  BufferGeometry, Color, Float32BufferAttribute, Fog, Mesh, Vector3, Vector4,
} from 'three'
import { SkiSky } from '../ride/sky'
import { clamp, ease, mix } from '../scene/field'
import type { Mountain } from '../scene/world'
import type { Raster, SkiField } from './grid'

/** The lane attribute lives on the actual terrain. Unlike UV-aligned parallel
 * lines, the corduroy follows each local tangent as the run turns downhill. */
function dressSnow(world:Mountain,field:SkiField,backdrop:Raster,fog:Fog,treeline:number){
  const material=world.model
  material.onBeforeCompile=shader=>{
    shader.uniforms.boardNight=world.night
    shader.uniforms.boardFog={value:fog.color}
    shader.uniforms.treeCeiling={value:treeline-field.datum}
    shader.uniforms.boardExtent={value:new Vector4(
      field.dem.x,field.dem.z,backdrop.x-field.dem.x,backdrop.z-field.dem.z,
    )}
    shader.vertexShader='attribute vec3 piste; varying vec3 runSurface; varying vec3 surfacePoint; varying vec2 slopeLight;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n runSurface=piste;surfacePoint=position;slopeLight=vec2(normal.y,dot(normal.xz,vec2(-.819,.573)));')
    shader.fragmentShader=`
      varying vec3 runSurface;
      varying vec3 surfacePoint;
      varying vec2 slopeLight;
      uniform float boardNight;
      uniform float treeCeiling;
      uniform vec3 boardFog;
      uniform vec4 boardExtent;
      float fleck(vec2 uv){
        vec3 p=fract(vec3(uv.xyx)*vec3(.1103,.1029,.1013));
        p+=dot(p,p.yzx+31.16);
        return fract((p.x+p.y)*p.z);
      }
      float wind(vec2 p){
        vec2 cell=floor(p),q=fract(p);
        q=q*q*(3.-2.*q);
        return mix(mix(fleck(cell),fleck(cell+vec2(1.,0.)),q.x),
          mix(fleck(cell+vec2(0.,1.)),fleck(cell+1.),q.x),q.y);
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 ground=surfacePoint.xz;
      float dist=length(vViewPosition);
      float pitch=slopeLight.x;
      float footprint=length(fwidth(ground));
      float width=max(fwidth(runSurface.x),.9);
      float groomed=1.-smoothstep(-width,width+1.3,runSurface.x);
      float nearDetail=1.-smoothstep(50.,280.,dist);
      float large=footprint<82.?mix(wind(ground*.011),.5,smoothstep(22.,82.,footprint)):.5;
      float ripple=footprint<8.?mix(wind(ground*.14),.5,smoothstep(2.4,8.,footprint)):.5;
      float shoulder=1.-smoothstep(.65,2.5+width,abs(runSurface.x-.8));
      float cliff=(1.-smoothstep(.56,.84,pitch+.11*large-.06*ripple))*(1.-groomed);
      vec3 shade=mix(vec3(.775,.855,.94),vec3(.994,1.012,1.018),groomed);
      shade=mix(shade,vec3(.334,.41,.485),cliff);
      // Retain cool, indirect light on slopes facing away from the sun in
      // a distant map view. The skier's close view uses the physical lights.
      float relief=smoothstep(320.,1800.,dist)*(1.-.76*boardNight);
      float facing=smoothstep(-.24,.19,slopeLight.y);
      vec3 alpine=mix(vec3(.55,.70,.88),vec3(1.085,1.065,1.026),facing);
      shade*=mix(vec3(1.),alpine,relief);
      // On a whole mountain range, one pixel can represent hundreds of
      // metres. Blend the canopy into larger valleys before it aliases.
      float stand=large*.28+ripple*.24+.24;
      if(footprint<116.)stand+=(wind(ground*.0033)-.5)*.48;
      if(footprint>18.){
        vec2 wide=mat2(.75,.66,-.66,.75)*ground;
        float valley=wind(wide*.00034);
        float woodland=.5+.52*(valley-.5)*(1.-smoothstep(590.,1800.,footprint));
        stand=mix(stand,woodland,smoothstep(18.,116.,footprint));
      }
      float forest=smoothstep(.43,.78,stand)*(1.-smoothstep(treeCeiling-220.,treeCeiling+95.,surfacePoint.y));
      forest*=smoothstep(305.,2140.,dist)*(1.-groomed)*smoothstep(.63,.88,pitch);
      shade=mix(shade,vec3(.268,.405,.49),forest*.88);
      float crystal=(large-.5)*.095+(ripple-.5)*.048;
      float edge=runSurface.y+wind(ground*.074)*.17;
      float stepSize=fwidth(edge);
      if(nearDetail>.001){
        float ridge=sin(edge*47.6)+.43*sin(edge*95.2);
        float seam=1.-smoothstep(.006,.018+stepSize*.16,abs(fract(edge*.234)-.5));
        float lines=.042*ridge*(1.-smoothstep(.027,.103,stepSize))-.056*seam;
        crystal+=nearDetail*(.026*(wind(ground*15.)-.5)+lines*groomed);
      }
      vec3 ceiling=vec3(.885,.923,.97);
      outgoingLight-=.83*max(vec3(0.),outgoingLight-ceiling);
      outgoingLight*=shade*(1.+crystal-.06*shoulder);
      outgoingLight+=vec3(.025,.054,.087)*boardNight;
      outgoingLight+=vec3(.67,.63,.54)*runSurface.z*boardNight*boardNight*(1.+crystal);
      vec2 offset=max(vec2(0.),(abs(ground)-boardExtent.xy)/boardExtent.zw);
      float margin=max(offset.x,offset.y);
      outgoingLight=mix(outgoingLight,boardFog,.23*smoothstep(.0,.33,margin)+.77*smoothstep(.31,1.,margin));
      #include <opaque_fragment>`)
  }
  world.figures.onBeforeCompile=shader=>{
    shader.uniforms.boardNight=world.night
    shader.fragmentShader='uniform float boardNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * vec3(.35,.37,.42) * boardNight;\n#include <opaque_fragment>')
  }
}

/** Concentric rows begin on the exact rim of the trail mesh, sharing positions
 * and normals. Beyond the detailed survey we shade the wider DEM in mist. */
function horizon(world:Mountain,field:SkiField,backdrop:Raster,coarse:boolean){
  const board=field.dem,sides=field.rim.length
  const rows=clamp(Math.floor((coarse?16000:26000)/sides),16,54)
  const points=new Float32Array((rows+1)*sides*3), lanes=new Float32Array(points.length)
  const normals=new Float32Array(points.length)
  const indices:number[]=[]
  const near=field.geometry.getAttribute('position')
  const normal=field.geometry.getAttribute('normal')
  const border=Math.min(backdrop.x-board.x,backdrop.z-board.z)
  const transition=clamp(backdrop.pitch*.94,280,980)
  const delta=clamp(backdrop.pitch*.32,38,270)
  const slope=new Vector3(),seam=new Vector3()
  for(let i=0;i<sides;i++){
    const key=field.rim[i]
    seam.fromBufferAttribute(normal,key)
    const px=near.getX(key), py=near.getY(key), pz=near.getZ(key)
    const nx=px/board.x,nz=pz/board.z
    // Continue the broader slope at the seam. Extrapolating the last short
    // triangle for a hundred metres creates radial grooves on the foothills.
    const reach=Math.min(74,board.x*.35,board.z*.35)
    const inner=field.at(px-nx*reach,pz-nz*reach,py)
    const edgeSlope=clamp((py-inner)/reach,-.48,.48)
    const next=(i+1)%sides
    for(let j=0;j<=rows;j++){
      const v=(j/rows)**1.73
      const offset=v*border
      const x=px+nx*(backdrop.x-board.x)*v,z=pz+nz*(backdrop.z-board.z)*v
      const far=backdrop.at(x,z)-field.datum
      const rolling=(Math.sin(x*.0048+z*.003)+Math.cos(z*.0061-x*.002))*5.7
      const blend=ease(offset/transition)
      const h=mix(py+edgeSlope*46*(1-Math.exp(-offset/46)),far+rolling,blend)
      const a=j*sides+i,b=j*sides+next
      points[3*a]=x;points[3*a+1]=h;points[3*a+2]=z
      lanes[3*a]=24
      // The outer ring triangles are long and narrow. Compute their normals
      // from the underlying square DEM samples to avoid radial shading bands.
      slope.set(
        backdrop.at(x-delta,z)-backdrop.at(x+delta,z),2*delta,
        backdrop.at(x,z-delta)-backdrop.at(x,z+delta),
      ).normalize().lerp(seam,1-blend).normalize().toArray(normals,3*a)
      if(j<rows)indices.push(a,a+sides,b,b,a+sides,b+sides)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('piste',new Float32BufferAttribute(lanes,3))
  g.setIndex(indices)
  g.setAttribute('normal',new Float32BufferAttribute(normals,3))
  g.computeBoundingSphere()
  const m=new Mesh(g,world.model)
  m.name='Hinterland'
  m.receiveShadow=true
  return m
}

export function mountSurface(world:Mountain,field:SkiField,backdrop:Raster,coarse:boolean,treeline:number){
  const terrain=field.dem
  const fog=new Fog(0xd3e8f8,320,8200)
  const snow=world.snow=new Mesh(field.geometry,world.model)
  snow.name='Snowfield'
  snow.castShadow=snow.receiveShadow=true
  world.field=field
  dressSnow(world,field,backdrop,fog,treeline)
  world.scene.add(snow,horizon(world,field,backdrop,coarse))
  const sky=new SkiSky(world.scene)
  world.scene.fog=fog
  const sun=world.sun
  const radius=Math.hypot(terrain.x,terrain.z)*1.02
  const middle=field.geometry.boundingBox!.getCenter(new Vector3())
  sun.castShadow=radius<22000
  sun.target.position.copy(middle)
  const shadow=sun.shadow
  shadow.mapSize.setScalar(coarse?2048:4096)
  shadow.normalBias=clamp(radius/3100,.25,2)
  shadow.bias=-.00011
  shadow.radius=1.35
  const distance=Math.max(3300,1.65*radius)
  Object.assign(shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:80,far:distance+radius*1.8})
  shadow.camera.updateProjectionMatrix()
  world.scene.add(sun,sun.target,world.sky)
  const tmp=new Color()
  world.globalLight=(range,close)=>{
    if(distance>3300)sun.position.sub(sun.target.position).setLength(distance).add(sun.target.position)
    fog.color.lerp(tmp.setHex(world.day==='night'?0x30497d:world.day==='sunset'?0xfbdacb:0xd3e8f8),.18)
    fog.near=Math.max(70,range*.98-950)
    // A large high-altitude area can have its first ridge 5 km away.
    // Preserve ridge silhouettes while the rider is close to the surface.
    fog.far=fog.near+9240+clamp(range/4700)*2320+Math.max(0,range-10000)*.84+close*910
    if(!world.scene.userData.ride)sky.update(world.day,false,performance.now()*.001)
    world.figures.emissive.setScalar(world.night.value*.045)
  }
}
