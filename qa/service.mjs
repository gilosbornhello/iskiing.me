/** QA runs exclusively on a loopback preview or the local offline file. */
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

export function workspace(task){
  const base=process.env.OSSTACK_SCRATCH_ROOT||join(tmpdir(),'osstack')
  mkdirSync(base,{recursive:true})
  return mkdtempSync(join(base,'iskiing-'+task+'-'))
}
export async function preview(folder){
  if(!folder&&process.env.SITE){
    const url=new URL(process.env.SITE)
    if(url.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Use a loopback HTTP preview')
    return {url:url.href,close:async()=>{}}
  }
  const child=spawn('python3',['deploy/preview.py','--port','0',...(folder?['--site',folder]:[])],{stdio:['ignore','pipe','pipe']})
  child.stderr.resume()
  const close=async()=>{
    if(child.exitCode!==null||child.signalCode)return
    const stopped=once(child,'exit')
    child.kill('SIGTERM')
    await stopped
  }
  try{
    const result=await Promise.race([once(child.stdout,'data'),once(child,'exit')])
    const url=/http:\/\/127\.0\.0\.1:\d+\//.exec(String(result[0]))?.[0]
    if(!url)throw Error('Could not start dist preview. Run npm run package -- --site-only first.')
    return {url,close}
  }catch(error){await close();throw error}
}
