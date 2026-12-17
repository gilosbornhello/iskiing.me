import { stat } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder
})
const source = 'build/yunding/raw.glb'
const dest = 'public/resorts/yunding/model.glb'
const doc = await io.read(source)
const names = doc.getRoot().listNodes().map(n => n.getName())
await doc.transform(
  dedup(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10,
    quantizeTexcoord: 14, quantizeColor: 8 }),
)
await io.write(dest, doc)
const check = await io.read(dest)
for (const name of names) {
  if (!check.getRoot().listNodes().some(n => n.getName() === name)) throw Error('Missing ' + name)
}
console.log(names.length, 'meshes. GLB bytes', (await stat(source)).size, '→', (await stat(dest)).size)
