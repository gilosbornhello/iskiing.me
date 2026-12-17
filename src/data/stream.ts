import { TextureLoader, type Texture, type BufferGeometry, Float32BufferAttribute } from 'three'
import { loading, type Launch } from '../loading'
import type { Atlas } from './resorts'

export type MountainParts=[ArrayBuffer,Atlas,ArrayBuffer,Texture,Texture]
interface PackMeta{sizes:number[];copies?:[number,number,number][];length?:number}

function parts(buf:ArrayBuffer){
  const view=new DataView(buf)
  if(view.getUint32(0)!==0x534b4931)throw Error('未识别的雪场资源')
  const size=view.getUint32(4,true)
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,size))) as PackMeta
  let pos=8+size
  const files=meta.sizes.map(n=>new Uint8Array(buf,(pos+=n)-n,n))
  if(pos!==buf.byteLength)throw Error('未能完整读取雪场')
  return {meta,files}
}
async function texture(bytes:Uint8Array<ArrayBuffer>){
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}))
  try{return await new TextureLoader().loadAsync(url)}
  finally{URL.revokeObjectURL(url)}
}
function forest(src:Uint8Array){
  const rows=src.length/14
  const pop=new Uint16Array(rows*7)
  for(let k=0;k<7;k++){
    let prev=0
    for(let i=0;i<rows;i++){
      const code=src[k*rows+i]+(src[(k+7)*rows+i]<<8)
      prev=pop[i*7+k]=(prev+((code>>>1)^-(code&1)))&65535
    }
  }
  return pop.buffer
}

// A missing or corrupted cache is never fatal. The normal full GLB is still
// available on the server and in the self-contained portable edition.
export async function openStarter(launch:Launch){
  const data=await launch.first
  if(!data)return
  loading(.79,'正在还原雪道地形','保留完整的坡度和滑行轨迹')
  const {files:[model,map,pop,shade,light]}=parts(data)
  const atlas=JSON.parse(new TextDecoder().decode(map)) as Atlas
  const bytes=model.slice().buffer
  const [shadow,lighting]=await Promise.all([texture(shade),texture(light)])
  const files:MountainParts=[bytes,atlas,forest(pop),shadow,lighting]
  return {files,detail:()=>openDetail(bytes,launch)}
}

async function openDetail(base:ArrayBuffer,launch:Launch){
  const {meta,files:[more]}=parts(await launch.more())
  const hd=new Uint8Array(meta.length!)
  let from=0,to=0
  for(const [pos,start,size] of meta.copies!){
    hd.set(more.subarray(from,from+pos-to),to)
    from+=pos-to
    hd.set(new Uint8Array(base,start,size),pos)
    to=pos+size
  }
  if(hd.length-to!==more.length-from)throw Error('高清数据长度错误')
  hd.set(more.subarray(from),to)
  return hd.buffer
}

export function provisionalSnow(g:BufferGeometry){
  const p=g.getAttribute('position')
  const uv=new Float32Array(p.count*2)
  for(let i=0;i<p.count;i++){
    uv[i*2]=.5+p.getX(i)/3840
    uv[i*2+1]=.5+p.getZ(i)/3200
  }
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
}
