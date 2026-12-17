import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three'
import { HeightField, clamp, ease, mix } from '../scene/field'
import { IndoorPlan } from './indoor'
import type { GridRecord, Slope } from './payload'

function cubic(a:number,b:number,c:number,d:number,t:number) {
  return b+.5*t*((c-a)+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}

/** Geo-referenced north-by-east raster. Atmospheric backdrop and skiable
 * terrain use the same local tangent coordinates and different sample pitches. */
export class Raster {
  /** Root mesh spacing. The source raster can be denser around long trails. */
  readonly step:number
  readonly pitch:number
  readonly rows:number
  readonly cols:number
  private readonly pixelsX:number
  private readonly pixelsZ:number
  readonly x:number
  readonly z:number
  readonly values:Float32Array
  low:number

  /** Datum offsets between two public DEMs can be larger than the entire
   * vertical range of a small hill. Shift the surrounding landscape together. */
  translate(dy:number){
    if(!dy)return
    this.low+=dy
    const a=this.values
    for(let i=0;i<a.length;i++)a[i]+=dy
  }

  constructor([pitch,,unit,rows,cols,residuals,density=1]:GridRecord,seaLevel=0){
    if(rows*cols!==residuals.length||rows<3||cols<3||pitch<=0||unit<=0||
      !Number.isInteger(density)||density<1||(rows-1)%density||(cols-1)%density)throw Error('高程网格无效')
    this.step=Math.round(pitch*density)
    this.pitch=this.step/density
    this.rows=(rows-1)/density+1
    this.cols=(cols-1)/density+1
    this.pixelsX=rows
    this.pixelsZ=cols
    this.x=this.step*(this.rows-1)*.5
    this.z=this.step*(this.cols-1)*.5
    const out=this.values=new Float32Array(residuals.length)
    let lowest=Infinity
    for(let i=0;i<rows;i++){
      let delta=0
      for(let j=0;j<cols;j++){
        const k=i*cols+j
        delta+=residuals[k]
        const h=out[k]=delta/unit+(i?out[k-cols]:0)
        if(h<lowest)lowest=h
      }
    }
    // Keep coastal terrain at sea level instead of exposing the seafloor.
    if(lowest<seaLevel)for(let i=0;i<out.length;i++)out[i]=Math.max(seaLevel,out[i])
    this.low=Math.max(lowest,seaLevel)
  }

  at(x:number,z:number) {
    const c=this.pixelsZ,r=this.pixelsX,v=this.values
    const u=clamp((x+this.x)/this.pitch,0,r-1)
    const w=clamp((z+this.z)/this.pitch,0,c-1)
    const i=Math.min(r-2,Math.floor(u)),j=Math.min(c-2,Math.floor(w))
    const iu=u-i,jw=w-j,k=i*c+j
    if(iu===0&&jw===0)return v[k]
    if(i<1||j<1||i+2>=r||j+2>=c)return mix(mix(v[k],v[k+1],jw),mix(v[k+c],v[k+c+1],jw),iu)
    return cubic(
      cubic(v[k-c-1],v[k-c],v[k-c+1],v[k-c+2],jw),
      cubic(v[k-1],v[k],v[k+1],v[k+2],jw),
      cubic(v[k+c-1],v[k+c],v[k+c+1],v[k+c+2],jw),
      cubic(v[k+2*c-1],v[k+2*c],v[k+2*c+1],v[k+2*c+2],jw),
      iu,
    )
  }
}

interface Span {
  x:number
  y:number
  z:number
  dx:number
  dz:number
  dy:number
  xx:number
  from:number
  actual:number
  width:number
  glow:number
  error:number
  correction:number
}

/** Nearest-piste lookup. Sample a run profile near the centre of the prepared
 * surface, gradually restoring the terrain slope outside the track. */
export class Corridors {
  readonly hall?:IndoorPlan
  readonly bias:number
  private readonly bins=new Map<number,Span[]>()
  private readonly terrain:Raster
  private readonly binSize:number
  private readonly core:number
  private readonly reach:number
  lateral=0
  distance=Infinity
  radius=0
  glow=0
  height=0
  heading=0

  constructor(terrain:Raster,slopes:Slope[],indoor:boolean) {
    this.terrain=terrain
    if(indoor)this.hall=new IndoorPlan(slopes)
    const offsets:number[]=[]
    if(!indoor)for(const path of slopes){
      const step=Math.ceil(path.points.length/22)
      for(let j=0;j<path.points.length;j+=step){
        const [x,y,z]=path.points[j]
        offsets.push(y-terrain.at(x,z))
      }
    }
    offsets.sort((a,b)=>a-b)
    const q=(p:number)=>offsets[Math.floor(offsets.length*p)]??0
    const median=q(.5)
    const coherent=q(.14)>0||q(.86)<0
    this.bias=offsets.length>=2&&(coherent||Math.abs(median)>13)?Math.round(median):0
    terrain.translate(this.bias)
    // On very large connected areas a triangle can span the entire trail.
    // Carry the survey correction across its full footprint before easing
    // back into the surrounding DEM, or isolated vertices become spikes.
    this.core=Math.max(4,terrain.step*.13)
    this.reach=Math.max(24,terrain.pitch*1.41)
    const binSize=this.binSize=Math.max(80,Math.round(this.reach*1.28))
    const nightMode=slopes.some(row=>row.lit===true)
    for(const slope of slopes){
      const pts=slope.points, radius=slope.width*.5
      const glow=slope.lit===true||indoor?1:!nightMode&&slope.lit!==false?.78:0
      let walked=0
      let from=pts[0][1]-terrain.at(pts[0][0],pts[0][2])
      for(let i=1;i<pts.length;i++){
        const [x,y,z]=pts[i-1], point=pts[i]
        const dx=point[0]-x,dz=point[2]-z,dy=point[1]-y
        const actual=Math.hypot(dx,dz)
        const err=point[1]-terrain.at(point[0],point[2])
        const span={x,y,z,dx,dz,dy,xx:1/(actual*actual),actual,width:radius,from:walked,glow,
          error:from,correction:err-from}
        from=err
        walked+=actual
        const pad=radius+this.core+this.reach
        const n0=Math.floor((Math.min(x,point[0])-pad)/binSize)
        const n1=Math.floor((Math.max(x,point[0])+pad)/binSize)
        const e0=Math.floor((Math.min(z,point[2])-pad)/binSize)
        const e1=Math.floor((Math.max(z,point[2])+pad)/binSize)
        for(let a=n0;a<=n1;a++) for(let b=e0;b<=e1;b++){
          const id=a*65536+b
          let bucket=this.bins.get(id)
          if(!bucket)this.bins.set(id,bucket=[])
          bucket.push(span)
        }
      }
    }
  }

  sample(x:number,z:number,render=true){
    const binSize=this.binSize
    const spans=this.bins.get(Math.floor(x/binSize)*65536+Math.floor(z/binSize))
    let nearest:Span|undefined, d2=Infinity, t=0
    if(spans)for(let i=0;i<spans.length;i++){
      const s=spans[i]
      const dx=x-s.x, dz=z-s.z
      const u=clamp((dx*s.dx+dz*s.dz)*s.xx)
      const sq=(dx-u*s.dx)**2+(dz-u*s.dz)**2
      if(sq<d2){d2=sq;nearest=s;t=u}
    }
    this.radius=nearest?.width??0
    this.distance=Math.sqrt(d2)
    if(!render)return
    const dem=this.terrain
    const base=dem.at(x,z)
    this.height=base
    this.glow=0
    this.lateral=0
    if(this.hall){
      this.height=this.hall.elevation(x,z,base)
      this.lateral=this.hall.across(x,z)
      this.heading=this.hall.yaw
      this.glow=.28
      return
    }
    if(!nearest||this.distance>this.radius+this.core+this.reach)return
    const s=nearest,r=s.width
    const vx=x-s.x,vz=z-s.z
    const signed=(vx*s.dz-vz*s.dx)/s.actual
    const along=(vx*s.dx+vz*s.dz)/s.actual
    const beyond=along-t*s.actual
    // Sparse long source chords retain intermediate relief instead of cutting
    // a straight trench into a convex mountain. At ski-scale we soften camber.
    let profile=s.y+t*s.dy
    const centre=dem.at(s.x+s.dx*t,s.z+s.dz*t)
    if(s.actual>70){
      // A kilometre-long chord cannot describe the high ridge between its
      // endpoints. Fade the endpoint bias well before it reaches another run.
      const edge=Math.min(t,1-t)*s.actual
      const confidence=1-ease((edge-18)/115)
      const h=centre+(s.error+t*s.correction)*confidence
      profile=mix(profile,h,ease((s.actual-70)/95))
    }
    profile+=clamp(beyond,-17,17)*clamp(s.dy/s.actual,-.68,.68)
    const core=Math.max(this.core,r*.35)
    // Restore the original side slope near each verge. This keeps opposing
    // hairpins at different heights without building a cliff between them.
    const camber=.06+.94*ease((this.distance-core*.55)/Math.max(r,core*.86))
    profile+=(base-centre)*camber
    const blend=1-ease((this.distance-core)/(this.reach+r*.62))
    const limit=Math.max(60,dem.pitch*1.96)
    this.height=base+clamp(profile-base,-limit,limit)*blend*.974
    this.lateral=signed
    this.heading=Math.atan2(s.dx,s.dz)
    const lamp=(s.from+t*s.actual)/62
    this.glow=s.glow*(.55+.45*Math.cos(2*Math.PI*lamp))*(1-ease(this.distance/(r+24)))
  }
}

// HeightField's regular Blender index is quadratic in *ground extent* for very
// large connected areas. This subclass keeps only the adaptive grid index.
const empty=new BufferGeometry().setAttribute('position',new Float32BufferAttribute([],3)).setIndex([])

/** Two neighbouring pistes can carry different recorded elevations. Relax
 * discontinuities near their shared verge, preferentially moving the less
 * constrained off-piste vertex. Plan coordinates and mesh connectivity stay put. */
function blendBanks(p:Float32Array,piste:number[],tri:Uint16Array|Uint32Array){
  const n=p.length/3
  const total=new Float32Array(n),weight=new Float32Array(n)
  const allowance=new Float32Array(n),limit=new Float32Array(tri.length)
  for(let i=0;i<n;i++)allowance[i]=clamp(.38+piste[i*3]*.025,.12,.96)
  for(let k=0;k<tri.length;k++){
    const a=tri[k],b=tri[k%3===2?k-2:k+1]
    const i=a*3,j=b*3
    const dx=p[i]-p[j],dz=p[i+2]-p[j+2],dy=p[i+1]-p[j+1]
    const run2=dx*dx+dz*dz,w=1/run2
    total[a]-=dy*w;weight[a]+=w
    total[b]+=dy*w;weight[b]+=w
    const grade=.74+Math.max(0,Math.min(piste[i],piste[j]))*.036
    limit[k]=grade*Math.sqrt(run2)
  }
  for(let i=0;i<n;i++){
    const k=i*3
    p[k+1]+=clamp(.26+.014*piste[k],.065,.47)*total[i]/weight[i]
  }
  // Neighbouring constraints share vertices. Alternate sweep directions so
  // a steep seam cannot simply move to an edge processed earlier in the pass.
  for(let pass=0;pass<8;pass++){
    let worst=0
    for(let t=0;t<tri.length;t++){
      const k=pass%2===0?t:tri.length-1-t
      const a=tri[k],b=tri[k%3===2?k-2:k+1],i=3*a+1,j=3*b+1
      const d=p[i]-p[j]
      if(Math.abs(d)<=limit[k])continue
      const excess=d-clamp(d,-limit[k],limit[k])
      const w=allowance[a]/(allowance[a]+allowance[b])
      p[i]-=excess*w
      p[j]+=excess*(1-w)
      worst=Math.max(worst,Math.abs(excess))
    }
    if(worst<.04)break
  }
}

/** A height field and its rendered triangle mesh share the very same vertices.
 * Refine only cells intersecting trails. Edge midpoints in a finer neighbour are
 * stitched with a fan, avoiding cracks without subdividing entire mountain ranges. */
export class SkiField extends HeightField {
  readonly geometry=new BufferGeometry()
  readonly datum:number
  readonly dem:Raster
  readonly rim:number[]=[]
  private readonly split:Int32Array
  private readonly starts:Uint32Array
  private readonly ends:Uint32Array
  private readonly points:Float32Array
  private readonly faces:Uint16Array|Uint32Array

  constructor(raster:Raster,lanes:Corridors,paths:Slope[],coarse=false){
    super(empty)
    this.dem=raster
    this.datum=Math.floor(Math.min(raster.low,...paths.map(path=>path.points.at(-1)![1]))/20)*20-60
    // Ungroomed flight descents follow the height field but have no
    // physical corduroy lanes, runway lighting or cut forest strips.
    const backcountry=paths.every(p=>p.powder)
    const rn=raster.rows-1, re=raster.cols-1, step=raster.step
    const roots=rn*re
    const budget=Math.max(roots+24000,coarse?82000:144000)
    const maximum=Math.ceil((budget-roots)/4.1)
    const split=this.split=new Int32Array(roots+maximum*4)
    let allocated=roots
    const length=paths.reduce((sum,path)=>sum+path.ground,0)
    const aim=Math.max(3.6, Math.sqrt(length*45/Math.max(1,budget-roots)))
    const depth=clamp(Math.ceil(Math.log2(step/aim)),0,7)
    const scale=1<<depth
    const refine=(i:number,j:number,levels:number)=>{
      const r=Math.floor(i), e=Math.floor(j)
      if(r<0||e<0||r>=rn||e>=re)return
      let node=r*re+e
      let u=i-r,v=j-e
      for(let k=0;k<levels;k++){
        if(!split[node]){
          if(allocated>=split.length)return
          split[node]=allocated
          allocated+=4
        }
        const x=u>=.5?1:0,z=v>=.5?1:0
        node=split[node]+2*x+z
        u=u*2-x;v=v*2-z
      }
    }
    // Refine broad cells first, so a limited mobile budget benefits all slopes.
    refineLevel:for(let k=1;k<=depth;k++){
      const stride=step/(1<<k)
      for(const path of paths){
        const width=path.width*.55
        for(let i=1;i<path.points.length;i++){
          if(allocated>=split.length)break refineLevel
          const a=path.points[i-1],b=path.points[i]
          const dx=b[0]-a[0],dz=b[2]-a[2],span=Math.hypot(dx,dz)
          const count=Math.ceil(span/(stride*.85))
          const offset=Math.max(width,stride*.71)/(step*span)
          const pi=dz*offset,pj=-dx*offset
          for(let v=0;v<=count;v++){
            const x=(a[0]+raster.x+dx*v/count)/step
            const z=(a[2]+raster.z+dz*v/count)/step
            refine(x,z,k);refine(x+pi,z+pj,k);refine(x-pi,z-pj,k)
          }
        }
      }
    }
    const start=this.starts=new Uint32Array(allocated)
    const end=this.ends=new Uint32Array(allocated)
    const ids=new Map<number,number>()
    const stride=scale*re+1
    const locations:number[]=[],attributes:number[]=[],tris:number[]=[]
    const vertex=(a:number,b:number)=>{
      const key=a*stride+b
      const existing=ids.get(key)
      if(existing!==undefined)return existing
      const x=a*step/scale-raster.x,z=b*step/scale-raster.z
      lanes.sample(x,z)
      const id=locations.length/3
      locations.push(x,lanes.height-this.datum,z)
      attributes.push(
        !backcountry&&lanes.distance<Infinity?clamp(lanes.distance-lanes.radius,-24,24):24,
        lanes.lateral,backcountry?0:lanes.glow,
      )
      ids.set(key,id)
      return id
    }
    const visit=(node:number,a:number,b:number,s:number,faces:boolean)=>{
      const child=split[node], half=s*.5
      if(child){
        visit(child,a,b,half,faces)
        visit(child+1,a,b+half,half,faces)
        visit(child+2,a+half,b,half,faces)
        visit(child+3,a+half,b+half,half,faces)
        return
      }
      if(!faces){
        vertex(a,b);vertex(a,b+s);vertex(a+s,b+s);vertex(a+s,b)
        return
      }
      // Collect any intermediate vertices emitted by one or more finer neighbours.
      const v=a*stride+b
      const side=s*stride
      start[node]=tris.length
      boundary.length=0
      collect(v,v+s)
      collect(v+s,v+s+side)
      collect(v+s+side,v+side)
      collect(v+side,v)
      if(boundary.length===4){
        const [p,q,r,t]=boundary
        // Use the gentler diagonal to avoid unnatural vertical creases.
        if(Math.abs(locations[p*3+1]-locations[r*3+1])<Math.abs(locations[q*3+1]-locations[t*3+1])){
          tris.push(p,q,r,p,r,t)
        }else tris.push(p,q,t,q,r,t)
      }else{
        const c=vertex(a+half,b+half)
        for(let j=0;j<boundary.length;j++)tris.push(c,boundary[j],boundary[(j+1)%boundary.length])
      }
      end[node]=tris.length
    }
    const boundary:number[]=[]
    const collect=(a:number,b:number)=>{
      const middle=(a+b)/2
      // The packed key alone cannot tell us whether a one-cell vertical edge
      // contains an integer midpoint. Horizontal and vertical steps differ.
      const dist=Math.abs(a-b)
      if((dist>=stride?dist>stride:dist>1)&&ids.has(middle)){
        collect(a,middle);collect(middle,b)
      }else boundary.push(ids.get(a)!)
    }
    for(const faces of [false,true])for(let i=0;i<rn;i++)for(let j=0;j<re;j++)
      visit(i*re+j,i*scale,j*scale,scale,faces)
    const rim=this.rim
    for(let i=0;i<re*scale;i++)if(ids.has(i))rim.push(ids.get(i)!)
    for(let i=0;i<rn*scale;i++){
      const k=i*stride+re*scale
      if(ids.has(k))rim.push(ids.get(k)!)
    }
    for(let i=re*scale;i>0;i--){
      const k=rn*scale*stride+i
      if(ids.has(k))rim.push(ids.get(k)!)
    }
    for(let i=rn*scale;i>0;i--)if(ids.has(i*stride))rim.push(ids.get(i*stride)!)
    const g=this.geometry
    this.points=new Float32Array(locations)
    this.faces=locations.length/3>65535?new Uint32Array(tris):new Uint16Array(tris)
    blendBanks(this.points,attributes,this.faces)
    g.setAttribute('position',new BufferAttribute(this.points,3))
    g.setAttribute('piste',new Float32BufferAttribute(attributes,3))
    g.setIndex(new BufferAttribute(this.faces,1))
    g.computeVertexNormals()
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }

  override at(x:number,z:number,fallback=-30){
    const d=this.dem
    if(x< -d.x||z< -d.z||x>d.x||z>d.z)return fallback
    const ni=(x+d.x)/d.step,nj=(z+d.z)/d.step
    const i=Math.min(d.rows-2,Math.floor(ni)), j=Math.min(d.cols-2,Math.floor(nj))
    let u=ni-i,v=nj-j,node=i*(d.cols-1)+j
    while(this.split[node]){
      const a=u>=.5?1:0,b=v>=.5?1:0
      node=this.split[node]+2*a+b
      u=u*2-a;v=v*2-b
    }
    const p=this.points,f=this.faces
    for(let k=this.starts[node],last=this.ends[node];k<last;k+=3){
      const a=f[k]*3,b=f[k+1]*3,c=f[k+2]*3
      const ax=p[a],az=p[a+2],dx=x-ax,dz=z-az
      const bx=p[b]-ax,bz=p[b+2]-az,cx=p[c]-ax,cz=p[c+2]-az
      const det=bx*cz-bz*cx
      const m=(dx*cz-dz*cx)/det,n=(dz*bx-dx*bz)/det
      if(m>=-1e-5&&n>=-1e-5&&m+n<=1.00001)
        return p[a+1]+m*(p[b+1]-p[a+1])+n*(p[c+1]-p[a+1])
    }
    return d.at(x,z)-this.datum
  }
}
