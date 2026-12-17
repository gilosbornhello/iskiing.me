/**
 * A normal build requests same-origin static files. The portable edition embeds
 * these same bytes in <script type="application/octet-stream"> blocks. Resolve
 * lazily to blob URLs, so opening the demo through file:// needs no CORS bypass.
 */
const local=new Map<string,string>()
export function asset(path:string) {
  if(local.has(path))return local.get(path)!
  const block=document.getElementById('asset:'+path)
  if(!block)return path
  const raw=atob(block.textContent||'')
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  const href=URL.createObjectURL(new Blob([bytes],{type:block.dataset.mime}))
  local.set(path,href)
  block.remove()
  return href
}
