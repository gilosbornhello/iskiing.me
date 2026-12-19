/** Shared by the web, portable viewer and print/export tools. */
export const nameZh='爱滑雪么'
export const nameEn='iskiing.me'
export const productTitle=nameZh+' · '+nameEn
export function pageTitle(page?:string){
  const locale=typeof document==='undefined'?'':document.documentElement?.lang
  const name=locale&&!locale.startsWith('zh')?nameEn:productTitle
  return page?page+' | '+name:name
}

// The compact initial is reserved for places too small for the full name.
export function emblem(ink='currentColor'){
  return `<circle fill="#ff7336" cx="39" cy="10" r="8.5"/><path fill="${ink}" d="M27 23h16L32 56H16z"/>`
}
export function wordmark(){
  return `<span class="is-mark"><b>iskiing<span class="brand-dot">.</span>me</b></span>`
}
