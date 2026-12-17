import {
  CanvasTexture, DoubleSide, Mesh, MeshLambertMaterial, RepeatWrapping,
  SRGBColorSpace, type BufferGeometry,
} from 'three'
import type { Mountain } from '../scene/world'

/** Four bays by two storeys. The two small repeatable canvases keep mullions,
 * balconies and evening lights independent of the number of mapped buildings. */
function finish(glass: boolean, lights: boolean) {
  const tile = document.createElement('canvas')
  tile.width = 512
  tile.height = 256
  const ctx = tile.getContext('2d')!
  const fill = (color: string | CanvasGradient,x: number,y: number,w: number,h: number) => {
    ctx.fillStyle = color
    ctx.fillRect(x,y,w,h)
  }
  fill(lights ? '#000' : glass ? '#29374c' : '#fffcf7',0,0,512,256)
  for (let i=0;i<8;i++) {
    const x = i%4*128, y = Math.floor(i/4)*128
    const left = glass ? x+5 : x+21, top = glass ? y+7 : y+20
    const w = glass ? 118 : 86, h = glass ? 114 : 76
    const sky = ctx.createLinearGradient(0,top,0,top+h)
    sky.addColorStop(0,glass ? '#38607b' : '#29384d')
    sky.addColorStop(.46,glass ? '#9ccad6' : '#738e9f')
    sky.addColorStop(.55,glass ? '#6797aa' : '#52647a')
    sky.addColorStop(1,'#2d454e')
    if (!lights && !glass) {
      fill('#b6947e',x,y,7,128)
      fill('#634943',x,y,3,128)
      fill('#48393b',left-4,top-4,w+8,h+8)
      fill('#b79a81',x+8,y+104,120,22)
    }
    const warm = glass || [0,2,3,5,6].includes(i)
    const lamp = ['#ffd488','#8e674e','#ed9559','#ffbe73'][i%4]
    fill(lights ? (warm ? lamp : '#0f2743') : sky,left,top,w,h)
    const metal = lights ? '#020102' : '#2d3542'
    fill(metal,left+w*.48,top,4,h)
    fill(metal,left,top+h*.33,w,4)
    if (!lights) {
      if (glass) {
        fill('#7b503e',x,y,5,128)
        fill('#e0a272',x+5,y,2,128)
        fill('#374151',x,y+119,128,9)
      } else {
        for (let j=0;j<11;j++) fill('#4c4447',x+12+j*10,y+84,3,28)
        fill('#634d4c',x+5,y+78,123,7)
        fill('#e5f0f4',x+5,y+75,123,4)
        fill('#52474b',x,y+110,128,18)
        fill('#fff',x,y+110,128,4)
      }
    } else if (!glass) {
      fill('#080604',left,top+h-18,w,8)
    }
  }
  const texture = new CanvasTexture(tile)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

export function facade(world: Mountain,geometry: BufferGeometry,glass: boolean) {
  const material = new MeshLambertMaterial({
    side:DoubleSide,vertexColors:true,map:finish(glass,false),
    emissive:0xffffff,emissiveMap:finish(glass,true),
  })
  const mesh = new Mesh(geometry,material)
  mesh.name = glass ? '山顶玻璃幕墙' : '酒店与山屋'
  mesh.onBeforeRender = () => {
    material.emissiveIntensity = .035+world.night.value*(glass ? .72 : .91)
  }
  return mesh
}
