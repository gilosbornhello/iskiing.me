/** Verify the finished file rather than relying on an encoder exit status. */
import {strict as assert} from 'node:assert'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {open,stat} from 'node:fs/promises'

const execute=promisify(execFile)
export async function verifyMovie(path,native=false){
  const {stdout}=await execute('ffprobe',['-v','error','-print_format','json','-show_format',
    '-show_streams','-show_chapters','-i',path])
  const {format,streams,chapters}=JSON.parse(stdout)
  const video=streams.find(t=>t.codec_type==='video'),audio=streams.find(t=>t.codec_type==='audio')
  const sub=streams.find(t=>t.codec_type==='subtitle')
  assert(video&&audio)
  const fps=native?24:30
  assert.equal(video.codec_name,'h264')
  assert.equal(video.pix_fmt,'yuv420p')
  assert.equal(video.color_space,'bt709')
  assert.equal(video.avg_frame_rate,fps+'/1')
  assert.equal(Number(video.nb_frames),60*fps)
  assert.equal(video.width/video.height,native?3/2:16/9)
  assert.equal(audio.codec_name,'aac')
  assert.equal(Number(audio.sample_rate),48000)
  assert.equal(audio.channels,2)
  assert.equal(chapters.length,native?11:18)
  if(native){
    assert.equal(sub.codec_name,'mov_text')
    assert.equal(sub.tags.language,'zho')
  }
  for(const d of [audio.duration,video.duration,format.duration,chapters.at(-1).end_time]){
    assert(Math.abs(Number(d)-60)<.025,'Incorrect duration '+d)
  }
  assert(format.tags.comment.includes('OpenStreetMap contributors')&&format.tags.comment.includes('Copernicus WorldDEM-30'))
  let end=0
  for(const {start_time,end_time,tags} of chapters){
    assert(tags.title.length>0&&Math.abs(end-Number(start_time))<.006&&Number(end_time)>end)
    end=Number(end_time)
  }
  const h=await open(path,'r')
  const header=Buffer.alloc(32768)
  try{await h.read(header,0,header.length,0)}finally{await h.close()}
  assert(header.includes('moov')&&(!header.includes('mdat')||header.indexOf('moov')<header.indexOf('mdat')),'Expected faststart')
  const size=(await stat(path)).size
  console.log(path,(size/1048576).toFixed(1)+' MiB',video.width+'×'+video.height,video.nb_frames+' frames',
    chapters.length+' chapters',audio.sample_rate+' Hz stereo')
}

if(import.meta.main)for(const path of process.argv.slice(2))await verifyMovie(path,path.includes('Blender'))
