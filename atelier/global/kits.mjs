/** Reuse the project's own Blender miniatures without downloading the flagship terrain.
 * Keep object transforms and quantization. Both loaders bake metres in the same way. */
import { mkdir, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
})
const source = 'public/resorts/yunding/model.glb'
const output = process.env.ISKIING_GLOBAL_OUTPUT || 'public/global'
await mkdir(output, { recursive: true })

// Only the passenger camera can see cabin interiors. Keep all of their original
// geometry in a separate file so the first ski run never waits for it.
for (const [file, interiors] of [['kits.glb', false], ['cabins.glb', true]]) {
  const dest = resolve(output, file)
  const doc = await io.read(source)
  const names = new Map()
  for (const node of doc.getRoot().listNodes()) {
    if (node.getName().endsWith('Inside') !== interiors || /^(Snowfield|Hinterland|IceCore|Lodge_|Ropeway_|Venue_|Carpet_|Summit_|Wayfinding)/.test(node.getName())) {
      node.dispose()
    } else {
      names.set(node.getName(), node)
    }
  }
  await doc.transform(prune({keepAttributes:true,keepLeaves:true}))
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (ext.extensionName === 'EXT_texture_webp') ext.dispose()
  }
  if (doc.getRoot().listTextures().length || !names.has(interiors ? 'CabinInside' : 'Gondola')) throw Error('Unexpected kit assets')
  await io.write(dest, doc)
  const restored = await io.read(dest)
  for (const node of restored.getRoot().listNodes()) {
    const reference = names.get(node.getName())
    if (!reference) throw Error('Unexpected kit name ' + node.getName())
    if (JSON.stringify(node.getWorldMatrix()) !== JSON.stringify(reference.getWorldMatrix())) throw Error('Unexpected transform')
    const check = node.getMesh().listPrimitives()[0]
    const before = reference.getMesh().listPrimitives()[0]
    for (const attribute of ['POSITION', 'NORMAL', 'COLOR_0']) {
      if (before.getAttribute(attribute).getCount() !== check.getAttribute(attribute).getCount()) {
        throw Error('Missing attribute ' + attribute + ' on ' + node.getName())
      }
    }
    names.delete(node.getName())
  }
  if (names.size) throw Error('Missing kits ' + Array.from(names.keys()).join(','))
  console.log(file, restored.getRoot().listNodes().length, 'bytes', (await stat(dest)).size)
}
