import {
  Scene, DirectionalLight, HemisphereLight, TextureLoader, SRGBColorSpace, Mesh, MeshLambertMaterial,
  MeshBasicMaterial, Vector3, PlaneGeometry, Float32BufferAttribute, FrontSide, DoubleSide,
  Color, Fog, type BufferGeometry, type MeshStandardMaterial, type PerspectiveCamera,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { resort, type Atlas } from '../data/resorts'
import { asset } from '../data/assets'
import { HeightField, clamp, ease } from './field'
import { groom } from './snow'
import { Forest } from './forest'
import { loading } from '../loading'
import { openStarter, provisionalSnow } from '../data/stream'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'

export type TimeOfDay = 'day' | 'sunset' | 'night'
export type Kits = Map<string,BufferGeometry>

const atmospheres = {
  day: {sky:0xd5eaff, ground:0xa3bfde, sun:0xfff5e0, ambient:1.56, direct:2.72, mist:0xd3e8f8, night:0, angle:.81},
  sunset: {sky:0xffdbdc, ground:0x9d83aa, sun:0xffb866, ambient:1.52, direct:3.16, mist:0xfbdacb, night:.28, angle:.68},
  night: {sky:0x83bbff, ground:0x36538c, sun:0x91c9ff, ambient:.65, direct:.61, mist:0x30497d, night:1, angle:.97},
}

async function request(path: string) {
  const res=await fetch(asset(resort.base+'/'+path))
  if (!res.ok) throw new Error('无法加载 ' + path + ' ('+res.status+')')
  return res
}

async function modelBytes(onProgress: (n:number)=>void) {
  const res=await request('model.glb')
  const expected=Number(res.headers.get('content-length') || 5200000)
  const reader=res.body?.getReader?.()
  if (!reader) return res.arrayBuffer()
  let bytes=0
  const chunks: Uint8Array<ArrayBuffer>[]=[]
  for (;;) {
    const {done,value}=await reader.read()
    if (done) break
    chunks.push(value as Uint8Array<ArrayBuffer>)
    bytes+=value.byteLength
    onProgress(Math.min(.77,bytes/expected*.77))
  }
  return new Blob(chunks).arrayBuffer()
}

/** Meshopt stores quantized coordinates in per-node local space. Unpack before world
 *  transforms or instancing, preserving the exact metre/mm conversion from Blender. */
function bake(mesh: Mesh) {
  const g=mesh.geometry
  const pos=g.getAttribute('position'), data = new Float32Array(pos.count*3)
  const v=new Vector3()
  for (let i=0;i<pos.count;i++) {
    v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000).toArray(data,i*3)
  }
  g.setAttribute('position',new Float32BufferAttribute(data,3))
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

export class Mountain {
  readonly scene=new Scene()
  readonly kits: Kits = new Map()
  prepareCabins?:()=>void
  readonly sun=new DirectionalLight()
  readonly sky=new HemisphereLight()
  readonly night={value:0}
  readonly enamel=new MeshLambertMaterial({vertexColors:true,side:DoubleSide})
  readonly figures=new MeshLambertMaterial({vertexColors:true,side:DoubleSide})
  private readonly environment=new Fog(0xcde5f7,6000,12000)
  private readonly tint=new Color()
  private readonly lightDirection=new Vector3()
  readonly model=new MeshLambertMaterial({side:FrontSide})
  private ridges!:Mesh<BufferGeometry,MeshLambertMaterial>
  readonly shadow=new MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.35})
  day: TimeOfDay='day'
  field!: HeightField
  snow!: Mesh
  forest!: Pick<Forest,'update'> & {clearSites?:(bounds:Array<[number,number,number,number]>)=>void}
  globalLight?:(distance:number,close:number)=>void
  atlas!: Atlas

  private detail?:()=>Promise<ArrayBuffer>
  async load(progress: (n:number)=>void) {
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const launch=resort.id==='yunding'?window.snowLaunch:undefined
    const fast=launch?.first?await openStarter(launch).catch(()=>{launch.clear();return undefined}):undefined
    if(launch)launch.first=null
    this.detail=fast?.detail
    const [bytes,atlas,trees,shade,lighting]=fast?.files??await Promise.all([
      modelBytes(progress),
      request('atlas.json').then(r=>r.json()) as Promise<Atlas>,
      request('forest.bin').then(r=>r.arrayBuffer()),
      new TextureLoader().loadAsync(asset(resort.base+'/shadow.webp')),
      new TextureLoader().loadAsync(asset(resort.base+'/lighting.webp')),
    ])
    if (atlas.version!==1 || !atlas.routes.length) throw Error('雪场数据不完整')
    this.atlas=atlas
    loading(.81,'正在装配山体与索道',atlas.routes.length+' 条滑行线路 · '+atlas.lifts.filter(l=>l.id!=='T').length+' 条主索道')
    const gltf=await loader.parseAsync(bytes,'')
    progress(.86)
    groom(this.model,this.night,lighting)
    const glow=this.night
    this.figures.onBeforeCompile=shader=>{
      // Sample the same pool of light as the snow below each moving figure.
      shader.uniforms.uNight=glow
      shader.uniforms.uLampMap={value:lighting}
      shader.vertexShader='varying vec2 lampUV;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 pLight=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
        lampUV=vec2(.5)+pLight.xz*vec2(1./3840.,-1./3200.);`)
      shader.fragmentShader='varying vec2 lampUV;\nuniform float uNight;\nuniform sampler2D uLampMap;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',
        `float beam=texture2D(uLampMap,lampUV).r;
        outgoingLight+=diffuseColor.rgb*vec3(.77,.69,.57)*beam*uNight*uNight;
        #include <opaque_fragment>`)
    }
    this.enamel.onBeforeCompile=shader=>{
      shader.uniforms.uNight=glow
      shader.fragmentShader='uniform float uNight;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float lit = step(.91, diffuseColor.r) * step(.48, diffuseColor.g) * (1.-step(.42, diffuseColor.b));
        outgoingLight += lit * uNight * vec3(1.4,.79,.21);
        #include <opaque_fragment>`)
    }
    this.addMeshes(gltf)
    loading(.89,'正在铺开林地与岩石','准备滑手与吊箱')
    if (!this.snow || (!this.detail&&!this.ridges) || !this.kits.has('Gondola')) throw Error('模型缺少山体或索道')
    this.forest=new Forest(this.scene,this.kits,new Uint16Array(trees))
    this.sun.castShadow=true
    this.sun.target.position.set(0,260,0)
    const shadow=this.sun.shadow
    const size=matchMedia('(pointer:coarse)').matches?2048:4096
    shadow.mapSize.set(size,size)
    shadow.normalBias=.84
    shadow.bias=-.00014
    shadow.radius=1.4
    Object.assign(shadow.camera,{left:-1980,right:1980,bottom:-1750,top:1750,near:290,far:6750})
    shadow.camera.updateProjectionMatrix()
    this.scene.add(this.sun,this.sun.target,this.sky)
    shade.colorSpace=SRGBColorSpace
    this.shadow.map=shade
    const floor=new Mesh(new PlaneGeometry(4800,4800),this.shadow)
    floor.rotation.x=-Math.PI/2
    floor.position.set(12,-21,-3)
    floor.renderOrder=-3
    this.scene.add(floor)
    this.scene.fog=this.environment
    this.light(1,4800)
    progress(.96)
  }

  private addMeshes(gltf:GLTF){
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse(obj=>{
      if (!(obj instanceof Mesh)) return
      const g=bake(obj)
      if (obj.name==='Snowfield') {
        if(!g.getAttribute('uv'))provisionalSnow(g)
        const previous=this.model.map
        this.model.map=(obj.material as MeshStandardMaterial).map
        if (this.model.map) this.model.map.anisotropy=4
        if(this.snow){
          // The new geometry shares the *same* positions and indices. Keep
          // HeightField, the camera and every animation on their current turn.
          this.snow.geometry.dispose()
          this.snow.geometry=g
          previous?.dispose()
          return
        }
        this.field=new HeightField(g)
        this.snow=new Mesh(g,this.model)
        this.snow.name=obj.name
        this.snow.castShadow=this.snow.receiveShadow=true
        this.scene.add(this.snow)
      } else if(obj.name==='Hinterland'){
        const mat=new MeshLambertMaterial({color:0xb2ccdf,fog:false,transparent:true})
        mat.onBeforeCompile=shader=>{
          shader.uniforms.uMist={value:this.environment.color}
          shader.fragmentShader='uniform vec3 uMist;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `float r=length(vViewPosition);
            float elevationHaze=smoothstep(250.,8700.,r);
            outgoingLight=mix(outgoingLight*.71,uMist,.28+.677*elevationHaze);
            diffuseColor.a*=1.-smoothstep(7350.,9700.,r);
            #include <opaque_fragment>`)
        }
        this.ridges=new Mesh(g,mat)
        this.ridges.name=obj.name
        this.ridges.renderOrder=-2
        this.scene.add(this.ridges)
      } else if (/^(IceCore|Lodge_|Ropeway_|Venue_|Carpet_|Summit_|Wayfinding)/.test(obj.name)) {
        const m=new Mesh(g,this.enamel)
        m.name=obj.name
        m.castShadow=obj.name!=='IceCore'
        m.receiveShadow=true
        this.scene.add(m)
      } else this.kits.set(obj.name,g)
    })
  }

  /** Optional second pass, completely outside the path to the first input. */
  sharpen(redraw:()=>void){
    if(!this.detail)return
    const more=this.detail
    this.detail=undefined
    const data=document.body.dataset
    if(window.snowLaunch?.saving){data.quality='standard';return}
    data.sharpening='true'
    requestAnimationFrame(()=>requestAnimationFrame(async()=>{
      try{
        const bytes=await more()
        const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'')
        this.addMeshes(gltf)
        data.quality='full'
        redraw()
      }catch{
        data.quality='standard'
        // Keep the functioning base model on network loss or a memory warning.
      }finally{delete data.sharpening}
    }))
  }

  light(k:number,distance:number) {
    const a=atmospheres[this.day]
    const tint=this.tint
    this.sky.color.lerp(tint.set(a.sky),k)
    this.sky.groundColor.lerp(tint.set(a.ground),k)
    this.sun.color.lerp(tint.set(a.sun),k)
    this.sun.intensity+=(a.direct-this.sun.intensity)*k
    this.sky.intensity+=(a.ambient-this.sky.intensity)*k
    this.night.value+=(a.night-this.night.value)*k
    this.sun.position.lerp(this.lightDirection.set(-.9,a.angle,.63).normalize().multiplyScalar(3300).add(this.sun.target.position),k)
    this.environment.color.lerp(tint.set(a.mist),k)
    this.environment.near=Math.max(86,distance*.98-950)
    const close=1-ease((distance-360)/650)
    this.environment.far=this.environment.near+1910+clamp(distance/3800)*7530+close*1020
    this.shadow.opacity=(.44+this.night.value*.26)*(1-close)
    if(this.globalLight)this.globalLight(distance,close)
    else if(this.ridges){
      this.ridges.visible=close>.002
      this.ridges.material.opacity=close
    }
    this.figures.emissive.setScalar(this.night.value*.046)
  }

  project(camera:PerspectiveCamera, shadowPass=false) {
    this.forest.update(camera,shadowPass)
  }
}
