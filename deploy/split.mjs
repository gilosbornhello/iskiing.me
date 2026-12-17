/** Divide the original meshopt GLB along buffer-view boundaries. No vertex
 * simplification or second copy of the terrain crosses the wire. The detail
 * GLB is assembled locally using three byte ranges already in the starter. */
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'

const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const align=n=>(4-n%4)%4
const padded=(data,value=0)=>Buffer.concat([data,Buffer.alloc(align(data.length),value)])
const json=x=>padded(Buffer.from(JSON.stringify(x)),32)
const ext='EXT_meshopt_compression'
const later=/^(Hinterland|Venue_|Wayfinding)/
const snow='Snowfield'

function partition(scene,bin,small,detail) {
  const doc=structuredClone(scene)
  assert(doc.nodes.every(n=>n.mesh!=null&&!n.children),'Expected a flat, baked Blender scene')
  const meshes=[],used=new Set([doc.images[0].bufferView]),accessors=new Map()
  function accessor(i){
    if(!accessors.has(i)) {
      accessors.set(i,accessors.size)
      used.add(doc.accessors[i].bufferView)
    }
    return accessors.get(i)
  }
  doc.nodes=doc.nodes.filter(o=>o.name===snow||later.test(o.name)===detail)
  doc.scenes[doc.scene].nodes=doc.nodes.map((node,i)=>{
    const m=doc.meshes[node.mesh]
    node.mesh=meshes.push(m)-1
    for(const p of m.primitives){
      // Full-resolution positions, faces and height queries are present from
      // frame one. Snow normals and planar UVs can be derived until HD arrives.
      if(!detail&&node.name===snow){
        delete p.attributes.NORMAL
        delete p.attributes.TEXCOORD_0
      }
      p.indices=accessor(p.indices)
      for(const k in p.attributes)p.attributes[k]=accessor(p.attributes[k])
    }
    return i
  })
  doc.meshes=meshes
  const order=[...used].sort((a,b)=>a-b)
  doc.accessors=[...accessors.keys()].map(i=>{
    const a=doc.accessors[i]
    a.bufferView=order.indexOf(a.bufferView)
    return a
  })
  const sections=[]
  let offset=0
  doc.bufferViews=order.map(i=>{
    const v=doc.bufferViews[i]
    const original=v.extensions?.[ext]??v
    assert.equal(original.buffer,0)
    const start=original.byteOffset||0
    const mip=i===doc.images[0].bufferView&&!detail
    const part=mip?small:bin.subarray(start,start+original.byteLength)
    const data=padded(part)
    sections.push({key:mip?'mip':i,data,offset})
    original.byteOffset=offset
    original.byteLength=part.length
    offset+=data.length
    return v
  })
  doc.images[0].bufferView=order.indexOf(doc.images[0].bufferView)
  doc.buffers[0].byteLength=offset
  const meta=json(doc)
  const header=Buffer.concat([Buffer.from('glTF'),word(2),word(28+meta.length+offset),
    word(meta.length),Buffer.from('JSON'),meta,word(offset),Buffer.from('BIN\0')])
  for(const s of sections)s.offset+=header.length
  return {header,sections,bytes:Buffer.concat([header,...sections.map(s=>s.data)])}
}

function archive(meta,...parts){
  const spec=json({...meta,sizes:parts.map(p=>p.length)})
  return Buffer.concat([Buffer.from('SKI1'),word(spec.length),spec,...parts])
}

/// Delta-code per-column 16-bit values. The decoded tree transforms are bit-exact.
function trees(src){
  const out=Buffer.alloc(src.length),rows=src.length/14
  assert(Number.isInteger(rows))
  for(let k=0;k<7;k++){
    let prev=0
    for(let i=0;i<rows;i++){
      const v=src.readUInt16LE(i*14+k*2)
      const diff=(v-prev)<<16>>16
      const code=((diff<<1)^(diff>>15))&65535
      out[k*rows+i]=code&255
      out[(k+7)*rows+i]=code>>>8
      prev=v
    }
  }
  return out
}

export async function split(dir='public/resorts/yunding'){
  const read=p=>readFileSync(dir+'/'+p)
  const input=read('model.glb'),len=input.readUInt32LE(12)
  const scene=JSON.parse(input.subarray(20,20+len))
  const bin=input.subarray(28+len)
  const img=scene.bufferViews[scene.images[0].bufferView]
  const map=bin.subarray(img.byteOffset,img.byteOffset+img.byteLength)
  const mip=await sharp(map).resize(720).webp({quality:76}).toBuffer()
  const base=partition(scene,bin,mip,false)
  const high=partition(scene,bin,null,true)
  const common=new Map(base.sections.map(s=>[s.key,s]))
  const extra=[high.header],copies=[]
  // Copies describe ordered ranges from the first or second file.
  for(const part of high.sections){
    const src=common.get(part.key)
    if(src){
      assert(src.data.equals(part.data))
      copies.push([part.offset,src.offset,src.data.length])
    }else extra.push(part.data)
  }
  const remainder=Buffer.concat(extra)
  const test=Buffer.alloc(high.bytes.length)
  let from=0,to=0
  for(const [pos,start,size] of copies){
    from+=remainder.copy(test,to,from,from+pos-to)
    base.bytes.copy(test,pos,start,start+size)
    to=pos+size
  }
  remainder.copy(test,to,from)
  assert(test.equals(high.bytes),'HD reassembly failed')
  const starter=archive({},base.bytes,read('atlas.json'),trees(read('forest.bin')),read('shadow.webp'),read('lighting.webp'))
  const detail=archive({copies,length:high.bytes.length},remainder)
  return {starter,detail}
}
