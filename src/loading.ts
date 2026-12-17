/** Shared loading contract. A blocked Cache API or a standalone copy of the
 * portable HTML must never prevent the original self-contained model loading. */
export interface Launch {
  saving?:boolean
  versioned?:(path:string)=>string
  engine?:()=>void
  layer?:(path:string,signal?:AbortSignal)=>Promise<Response>
  first:Promise<ArrayBuffer|null>|null
  more:()=>Promise<ArrayBuffer>
  clear():void
  show(value:number,title?:string,sub?:string):void
}
declare global {interface Window {snowLaunch?:Launch}}
export function loading(value:number,title?:string,sub?:string){
  if(window.snowLaunch)return window.snowLaunch.show(value,title,sub)
  const box=document.getElementById('loader')
  if(!box)return
  const bar=box.querySelector('progress')!
  bar.value=Math.max(bar.value,value)
  const n=Math.round(100*bar.value)+'%'
  box.style.setProperty('--done',n)
  box.querySelector('.load-number')!.textContent=n
  if(title)box.querySelector('strong')!.textContent=title
  if(sub!=null)box.querySelector('.load-note')!.textContent=sub
}

/** Only the optimized web build has fingerprinted paths. Local tools and
 * external test harnesses can keep serving the unversioned source data. */
export function fetchLayer(path:string,signal?:AbortSignal):Promise<Response>{
  if(typeof window!=='undefined'&&window.snowLaunch?.layer&&(path.startsWith('/global/')||path.startsWith('/planet/')||path.startsWith('/resorts/')&&(path.endsWith('/atlas.json')||path.endsWith('.bin')))){
    return window.snowLaunch.layer(path,signal)
  }
  return fetch(path,{signal})
}
export function versioned(path:string){
  return typeof window!=='undefined'?window.snowLaunch?.versioned?.(path)??path:path
}
