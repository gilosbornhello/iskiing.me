import type { InstancedMesh } from 'three'

/** Matrices are packed at the front of a capacity-sized attribute. Upload only
 * the live prefix. An invisible batch will regenerate its prefix on re-entry. */
export function publishInstances(batch:InstancedMesh,count=batch.count) {
  batch.count=count
  batch.visible=count>0
  const buffer=batch.instanceMatrix
  buffer.clearUpdateRanges()
  if(!count)return
  if(count<buffer.count)buffer.addUpdateRange(0,count*16)
  buffer.needsUpdate=true
}
