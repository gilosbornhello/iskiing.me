/** A one-minute cut of the real, public "展播" view. No in-page hooks.
 * Chrome's frame clock advances in 1/30 s steps, independently of encoding speed.
 * Run against dist after packaging. The first pass saves one segment per camera.
 */
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdir,writeFile,rename} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {preview,workspace} from './service.mjs'
import {sounds} from './score.mjs'
import {verifyMovie} from './media.mjs'

const fps=30,width=1920,height=1080,fade=8
// Frames in the finished source and 30 Hz in-points in each public view.
const scenes=[[151,0],[120,18],[90,9],[90,42],[90,66],[120,24],[90,21],[75,26],
  [165,18],[120,36],[90,46],[75,81],[90,34],[156,41],[90,65],[90,9],[105,42],[129,3]]
const nFrames=scenes.reduce((out,[frames])=>out+frames,0)-(scenes.length-1)*fade
assert.equal(nFrames,60*fps)
const destination=resolve('docs/云顶微缩雪场.mp4')
const base=process.env.FILM_DIR||workspace('film')
console.log('Working folder',base)
await mkdir(base,{recursive:true})
await writeFile(join(base,'edit.json'),JSON.stringify({fps,scenes,fade}))
const clips=scenes.map((_,i)=>join(base,'shot-'+(i+1)+'.mp4'))
const cut=join(base,'picture.mp4')
const selected=process.env.CUES?.split(',').map(Number)
function encoder(args,pipe=false){
  const job=spawn('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y',...args],
    {stdio:[pipe?'pipe':'ignore','ignore','inherit']})
  const result=once(job,'close')
  return {stdin:job.stdin,finish:async()=>{assert.equal((await result)[0],0,'ffmpeg failed')}}
}

async function film(){
  const local=await preview()
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true})
  try{
    const page=await browser.newPage({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1})
    const cdp=await page.context().newCDPSession(page)
    const now=Date.UTC(2026,11,16,6)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
    await page.clock.install({time:new Date(now)})
    await page.clock.pauseAt(new Date(now+2000))
    for(const [idx,[frames,start]] of scenes.entries()){
      const number=idx+1
      if(selected&&!selected.includes(number))continue
      const time=Date.now()
      await page.goto(local.url+'?view=show&paused=0&cinema=1&shot='+number)
      await page.locator('body[data-ready=true][data-view=show]').waitFor()
      await page.evaluate(()=>document.fonts.ready)
      await page.clock.fastForward(32)
      await page.waitForTimeout(620)
      const title=await page.locator('.story-title').innerText()
      const out=clips[idx]+'.part.mp4'
      const file=encoder(['-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
        '-vf','scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
        '-an','-c:v','libx264','-threads','5','-preset','veryfast','-crf','12','-g','60',
        '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',out],true)
      const unique=new Set()
      try{
        for(let i=0;i<frames+start;i++){
          const elapsed=Math.round((i+1)*1000/fps)-Math.round(i*1000/fps)
          await page.clock.fastForward(elapsed)
          if(i<start)continue
          const encoded=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:96,fromSurface:true})
          const bytes=Buffer.from(encoded.data,'base64')
          unique.add(createHash('sha1').update(bytes).digest('hex'))
          if(i===start+Math.floor(frames*.5))await writeFile(join(base,'still-'+number+'.jpg'),bytes)
          if(!file.stdin.write(bytes))await once(file.stdin,'drain')
        }
      }finally{
        file.stdin.end()
        await file.finish()
      }
      assert.equal(await page.locator('.story-title').innerText(),title)
      assert.deepEqual(errors,[])
      await rename(out,clips[idx])
      console.log(number,title,unique.size+'/'+frames,'unique frames',((Date.now()-time)/1000).toFixed(1)+' s')
      assert(unique.size/frames>.98,'Motion stalled in shot '+number)
    }
  }finally{await browser.close();await local.close()}
}

async function joinShots(){
  const inputs=clips.flatMap(name=>['-threads','2','-i',name])
  let offset=scenes[0][0]
  let chain=clips.map((_,i)=>'['+i+':v]settb=1/30,setpts=PTS-STARTPTS[v'+i+']').join(';')
  let last='v0'
  for(let i=1;i<clips.length;i++){
    offset-=fade
    chain+=';['+last+'][v'+i+']xfade=transition=fade:duration='+fade/fps+':offset='+offset/fps+'[j'+i+']'
    offset+=scenes[i][0]
    last='j'+i
  }
  chain+=';['+last+']fade=t=out:s=1782:n=18,format=yuv420p[output]'
  await encoder([...inputs,'-filter_complex_threads','3','-filter_complex',chain,'-map','[output]',
    '-c:v','libx264','-preset','medium','-crf','17','-g','60','-threads','6','-pix_fmt','yuv420p',
    '-movflags','+faststart','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',cut]).finish()
  const sound=join(base,'alpine.wav')
  const low='release/云顶一分钟.mp4'
  await sounds(base,false)
  await encoder(['-i',cut,'-i',sound,'-f','ffmetadata','-i',join(base,'chapters.txt'),
    '-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2','-c:v','copy','-c:a','aac',
    '-b:a','192k','-movflags','+faststart','-t','60',destination+'.part.mp4']).finish()
  await verifyMovie(destination+'.part.mp4')
  await rename(destination+'.part.mp4',destination)
  await mkdir('release',{recursive:true})
  await encoder(['-i',destination,'-vf','scale=1280:720:flags=lanczos','-c:v','libx264',
    '-preset','medium','-threads','6','-crf','21','-maxrate','1840k','-bufsize','2900k',
    '-g','60','-pix_fmt','yuv420p','-c:a','aac','-b:a','112k','-map_metadata','0',
    '-movflags','+faststart','-t','60',low+'.part.mp4']).finish()
  await verifyMovie(low+'.part.mp4')
  await rename(low+'.part.mp4',low)
}
if(!process.argv.includes('--join-only'))await film()
if(!process.argv.includes('--clips-only'))await joinShots()
