/** In-app browsers can suspend a page without losing its document, or expose
 * older APIs than the installed system browser. No WeChat bridge is required. */
export const inWechat=typeof navigator!=='undefined'&&/MicroMessenger/i.test(navigator.userAgent)

if(typeof document!=='undefined'){
  if(inWechat)document.documentElement.dataset.wechat='true'
  // iOS 15.0–15.3 and earlier XWeb builds lack Array.at, including in GPU helpers.
  for(const proto of [Array.prototype,Float32Array.prototype,Float64Array.prototype,Uint8Array.prototype,Uint16Array.prototype,Uint32Array.prototype]){
    if(typeof proto.at!=='function')Object.defineProperty(proto,'at',{
      configurable:true,writable:true,
      value:function(index:number){
        const n=Math.trunc(index)||0
        return this[n<0?this.length+n:n]
      }
    })
  }
}

/** Keep our existing close button and copyable text when showModal is missing.
 * Only the target node gets a shim, so pages with native dialogs are unaffected. */
export function supportDialog(dialog:HTMLDialogElement){
  if(typeof dialog.showModal==='function')return
  dialog.setAttribute('role','dialog')
  dialog.setAttribute('aria-modal','true')
  dialog.classList.add('basic-dialog')
  const dismiss=()=>{
    if(!dialog.hasAttribute('open'))return
    dialog.removeAttribute('open')
    dialog.dispatchEvent(new Event('close'))
  }
  Object.defineProperties(dialog,{
    open:{get:()=>dialog.hasAttribute('open')},
    showModal:{value:()=>dialog.setAttribute('open','')},
    close:{value:dismiss}
  })
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss()})
}
