/** NASA Earth Observatory imagery. See public/planet/credits.txt for credits.
 * Generate the local WebGL texture mip levels before the browser build. */
import {readFile,writeFile,mkdir,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import sharp from 'sharp'

const dir=process.argv[2]||'build/earth'
const output='src/earth/media'
await mkdir(dir,{recursive:true})
await mkdir(output,{recursive:true})
const files=[
  ['day','images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg',[[768,60],[4096,83],[2304,76]]],
  ['cloud','content-feature/bluemarble/images/cloud_combined_2048.jpg',[[512,42],[2048,73],[1024,59]]],
  ['night','images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg',[[1024,70],[3072,85],[1536,78]]]
]
for(const [name,path,levels] of files){
  const url='https://assets.science.nasa.gov/content/dam/science/esd/eo/'+path
  const out=join(dir,path.split('/').at(-1))
  try{await access(out)}catch{
    const res=await fetch(url)
    if(!res.ok)throw Error('Could not download NASA image '+name)
    await writeFile(out,new Uint8Array(await res.arrayBuffer()))
  }
  const raw=await readFile(out)
  console.log(name,createHash('sha256').update(raw).digest('hex'))
  for(const [i,[width,quality]] of levels.entries()){
    if(process.argv.includes('--mobile-only')&&i!==2)continue
    const info=await sharp(raw).resize(width,width/2,{fit:'fill'}).webp({quality,effort:5})
      .toFile(join(output,name+['','-hd','-hd-mobile'][i]+'.webp'))
    console.log(info.width,info.height,info.size)
  }
}
