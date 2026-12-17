// Test the compressed, shipped model rather than an idealised height function.
import { readFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { HeightField, Way } from '../src/scene/field.ts'
import { Rider, riderCount } from '../src/scene/motion.ts'

export const base = 'public/resorts/yunding/'
export const atlas = JSON.parse(await readFile(base+'atlas.json','utf8'))
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
export const scene = (await io.read(base+'model.glb')).getRoot()
export const meshes = new Map(scene.listNodes().filter(n=>n.getMesh()).map(n=>[n.getName(),n]))

export function geometry(node,scale=1000) {
  const m = new Matrix4().fromArray(node.getWorldMatrix())
  const p = node.getMesh().listPrimitives()[0]
  const pos = p.getAttribute('POSITION')
  const vertex = new Vector3()
  const a = new Float32Array(pos.getCount()*3)
  const tmp = []
  for(let i=0;i<pos.getCount();i++) vertex.fromArray(pos.getElement(i,tmp)).applyMatrix4(m).multiplyScalar(scale).toArray(a,i*3)
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(a,3))
  geo.setIndex(Array.from(p.getIndices().getArray()))
  geo.computeBoundingBox()
  return geo
}
export const snow = geometry(meshes.get('Snowfield'))
export const field = new HeightField(snow)
export function skiers(run) {
  const path = new Way(run.points)
  const count=riderCount(run,path)
  return Array.from({length:count},(_,n)=>new Rider(run,path,n,count,field,atlas))
}
