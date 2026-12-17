/** Assemble Cycles frames, optional Mandarin labels and two-channel Foley. */
import {mkdir,rename,stat} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {sounds,run} from './score.mjs'
import {verifyMovie} from './media.mjs'

assert(process.env.NATIVE_DIR,'Point NATIVE_DIR at the rendered Cycles PNG sequence')
const base=resolve(process.env.NATIVE_DIR)
const outfile=resolve('release/云顶Blender展播.mp4')
const partial=outfile+'.part.mp4'
for(let n=1;n<=1440;n++){
  const path=join(base,'f'+String(n).padStart(4,'0')+'.png')
  assert((await stat(path)).size>1000,'Empty render '+path)
}
await mkdir('release',{recursive:true})
await sounds(base,true)
await run('ffmpeg',['-hide_banner','-nostdin','-xerror','-loglevel','error','-y','-threads','4',
  '-framerate','24','-start_number','1','-i',join(base,'f%04d.png'),'-i',join(base,'alpine.wav'),
  '-f','ffmetadata','-i',join(base,'chapters.txt'),'-i',join(base,'chapters.srt'),
  '-map','0:v:0','-map','1:a:0','-map','3:s:0','-map_metadata','2','-map_chapters','2',
  '-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
  '-c:v','libx264','-preset','medium','-crf','17','-threads','6','-g','48','-pix_fmt','yuv420p',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-c:a','aac','-b:a','192k','-c:s','mov_text','-metadata:s:s:0','language=zho',
  '-metadata:s:s:0','handler_name=中文镜头说明','-disposition:s:0','0',
  '-t','60','-movflags','+faststart',partial])
await verifyMovie(partial,true)
await rename(partial,outfile)
console.log(outfile)
