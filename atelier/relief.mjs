/** Build the north-up printable companion without requiring the WebGL game. */
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { exhibitAreas as areas, load } from '../qa/global-harness.mjs'
import { prepareExhibit } from '../src/global/exhibit.ts'
import { modelIds } from '../src/data/series.ts'
import { useResort } from '../src/data/resorts.ts'
import { sheet } from '../src/scene/sheet.ts'

function paper(raster,backdrop,{north,west,width,height}){
  const w=800,h=960, pitch=width/w
  const values=new Float32Array(w*h), rgb=Buffer.alloc(w*h*3)
  for(let i=0;i<h;i++)for(let j=0;j<w;j++){
    const x=north-i*height/h,z=west+j*pitch
    const t=Math.min(1,Math.max(0,Math.min(raster.x-Math.abs(x),raster.z-Math.abs(z))/160))
    values[i*w+j]=t*raster.at(x,z)+(1-t)*backdrop.at(x,z)
  }
  for(let i=0;i<h;i++)for(let j=0;j<w;j++){
    const k=i*w+j, a=values[k]
    const dy=(values[j===w-1?k:k+1]-values[j===0?k:k-1])/(2*pitch)
    const dx=(values[i===0?k:k-w]-values[i===h-1?k:k+w])/(2*pitch)
    const sl=Math.hypot(dx,dy)
    const b=1/Math.hypot(1,sl)
    const light=(.65-.47*dx+.60*dy)*b
    const line=Math.min(1,Math.max(0,1-Math.abs(a-50*Math.round(a/50))/Math.max(.38,sl*pitch*.98)))
    const d=Math.max(0,Math.min(1,(1-light)*.85+line*.15))
    rgb[k*3]=253-87*d
    rgb[k*3+1]=254-59*d
    rgb[k*3+2]=255-41*d
  }
  return sharp(rgb,{raw:{width:w,height:h,channels:3}}).webp({quality:80,effort:6}).toBuffer()
}

const xyz=points=>points.map(p=>p.map(v=>Math.round(v*10)/10))
for(const id of process.env.ONLY?.split(',')||modelIds){
  assert(modelIds.includes(id))
  const a=areas.find(r=>r.id===id)
  const {board,field,raster,backdrop,resort}=load(a,true)
  const {atlas}=board
  const view=prepareExhibit(resort,atlas)
  useResort(view)
  const dir='public/resorts/'+id
  const page={version:1,datum:atlas.datum,locator:atlas.locator,
    exhibit:{id,name:view.name,english:view.english,region:view.region,summit:view.summit,elevation:view.elevation,base:view.base,simulation:a.simulation},
    routes:atlas.routes.map(({id,name,points,source,level,top,bottom,modelLength})=>({id,name,source,level,top,bottom,modelLength:Math.round(modelLength),points:xyz(points)})),
    lifts:atlas.lifts.map(({id,name,loop,label,seats,type,upSamples,flight})=>({id,name,loop:xyz(loop.slice(0,upSamples)),label,seats,type,upSamples,flight}))}
  assert(page.routes.every(r=>Number.isFinite(r.modelLength)&&r.modelLength>0))
  const {traces}=sheet(page)
  assert.equal(traces.length,a.runs+a.lifts)
  assert(traces.every(t=>t.path.every(([x,y])=>x>0&&x<800&&y>0&&y<960)))
  const bad=traces.filter(t=>t.pin.x<0||t.pin.y<0)
  assert.equal(bad.length,0)
  const map=await paper(raster,backdrop,atlas.locator)
  await mkdir(dir,{recursive:true})
  await writeFile(dir+'/locator.webp',map)
  await writeFile(dir+'/atlas.json',JSON.stringify(page))
  console.log(id,traces.length,'lines ·',map.length,'bytes ·',view.show.length,'shots')
  field.geometry.dispose()
}
