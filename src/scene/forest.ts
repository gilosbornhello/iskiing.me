import { Frustum, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3,
  type PerspectiveCamera, type Scene, type BufferGeometry } from 'three'
import type { Kits } from './world'
import { publishInstances } from './instances'

/** Fixed transforms. Splice a compact set of nearby detailed trees into a distant forest. */
export class Forest {
  private readonly groups:InstancedMesh[]=[]
  private readonly origins:Vector3[]=[]
  private readonly transforms:Matrix4[]=[]
  private readonly kind:number[]=[]
  private readonly frustum=new Frustum()
  private readonly matrix=new Matrix4()
  private readonly previous=new Vector3(1e6,0,0)
  private readonly rotation=new Quaternion()
  private readonly quality=matchMedia('(pointer:coarse)').matches ? 430 : 625
  private readonly counts=new Uint32Array(11)
  private cachedFar=false
  private fov=0

  constructor(scene:Scene,kits:Kits,pop:Uint16Array) {
    const axis=new Vector3(0,1,0)
    const count=new Uint32Array(7)
    for (let i=0;i<pop.length;i+=7) {
      const p=new Vector3(pop[i]/16-1920,pop[i+2]/32,-pop[i+1]/16+1600)
      const h=pop[i+4]/100, w=h*pop[i+6]/1000
      const q=new Quaternion().setFromAxisAngle(axis,pop[i+5]/1000)
      this.origins.push(p)
      this.transforms.push(new Matrix4().compose(p,q,new Vector3(w,h,w)))
      this.kind.push(pop[i+3])
      count[pop[i+3]]++
    }
    const foliage=new MeshLambertMaterial({vertexColors:true})
    for(let i=0;i<11;i++){
      const name=i<4?'TreeFar'+i:i<7?'Rock'+(i-4):'Tree'+(i-7)
      const g=kits.get(name) as BufferGeometry
      const mesh=new InstancedMesh(g,foliage,count[i<7?i:i-7])
      mesh.name=name
      mesh.castShadow=mesh.receiveShadow=true
      mesh.frustumCulled=false
      this.groups.push(mesh)
      scene.add(mesh)
    }
  }

  update(cam:PerspectiveCamera, shadowPass=false) {
    // At overview distance all instances use the same LOD and are submitted only once.
    const far=shadowPass||cam.position.lengthSq()>3200**2
    if (far && this.cachedFar) return
    if (!far && !this.cachedFar && this.previous.distanceToSquared(cam.position)<2.0 &&
        this.rotation.angleTo(cam.quaternion)<.003 && this.fov===cam.aspect) return
    this.cachedFar=far
    this.previous.copy(cam.position)
    this.rotation.copy(cam.quaternion)
    this.fov=cam.aspect
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    const planes=this.frustum.planes
    this.counts.fill(0)
    const nearSq=this.quality**2
    for(let i=0;i<this.origins.length;i++) {
      const p=this.origins[i]
      let kind=this.kind[i]
      if (!far) {
        let visible=true
        for(let j=0;j<6;j++) if(planes[j].distanceToPoint(p)<-42){ visible=false; break }
        if(!visible)continue
        if(kind<4 && cam.position.distanceToSquared(p)<nearSq)kind+=7
      }
      this.groups[kind].setMatrixAt(this.counts[kind]++,this.transforms[i])
    }
    this.groups.forEach((group,i)=>publishInstances(group,this.counts[i]))
  }
}
