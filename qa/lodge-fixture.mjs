import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { compileAtlas, describe } from '../src/global/atlas.ts'
import { Raster, Corridors, SkiField } from '../src/global/grid.ts'
import { readRopes, readSlopes } from '../src/global/payload.ts'
import { Directory } from '../src/lodge/domain.ts'

/** Same DEM, corridors, paths and lift parameters as the browser. No renderer. */
export function loadDirectory(id,coarse=false) {
  const payload = gunzipSync(readFileSync('public/global/sites/'+id+'.bin'))
  const data = JSON.parse(payload.toString('utf8'))
  const slopes = readSlopes(data), ropes = readRopes(data)
  const dem = new Raster(data.near,Math.min(0,data.area.low))
  const field = new SkiField(dem,new Corridors(dem,slopes,data.area.indoor),slopes,coarse)
  const board = compileAtlas(data,field,slopes,ropes,coarse)
  const directory = new Directory(board.atlas,describe(data,board),board.site)
  return {directory,field}
}
