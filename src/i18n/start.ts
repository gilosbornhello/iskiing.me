import {loadTable} from './tables'
import { automatic, automaticLanguage, explicitLanguage, lang, locales, names, tags, languageURL, remember, register, localize, type Language } from './core'
import './languages.css'

const label={zh:'切换语言',en:'Choose language',ja:'言語を選択',es:'Elegir idioma',ar:'اختر اللغة'}
const autoLabel={zh:'自动匹配',en:'Automatic',ja:'自動選択',es:'Automático',ar:'تلقائي'}
const short={zh:'中文',en:'EN',ja:'日本語',es:'ES',ar:'عربي'}
const graphic='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h12M8 2v3M5 9c1.8 3.3 4.2 5.4 7 7M12 5c-.8 5-4 10-9 12m10 4 4.5-11L22 21m-7.5-3h6"/></svg>'
function mount(el:Element){
  if(el.querySelector('.locale-switch'))return
  const control=document.createElement('label')
  control.className='locale-switch'
  control.translate=false
  control.title=label[lang]
  control.innerHTML=graphic+'<span>'+short[lang]+'</span><select aria-label="'+label[lang]+'">'+
    '<option value="auto"'+(automatic?' selected':'')+'>'+autoLabel[lang]+' · '+names[automaticLanguage]+'</option>'+
    locales.map(code=>' <option value="'+code+'" lang="'+tags[code]+'" dir="'+(code==='ar'?'rtl':'ltr')+'"'+(!automatic&&lang===code?' selected':'')+'>'+names[code]+'</option>').join('')+'</select>'
  const select=control.querySelector('select')!
  select.addEventListener('change',()=>{
    const next=select.value as Language|'auto'
    if(next==='auto'){
      remember(next)
      const url=new URL(location.href)
      url.searchParams.delete('lang')
      location.replace(url.href)
      return
    }
    if(!locales.includes(next))return
    remember(next)
    location.replace(languageURL(location.href,next))
  })
  el.append(control)
}
const attrs=['title','aria-label','aria-description','aria-valuetext','placeholder','alt']
const skip='script,style,textarea,code,kbd,[translate="no"],[data-no-i18n]'
function attribute(el:Element,key:string){
  const value=el.getAttribute(key)
  if(!value)return
  const translated=localize(value)
  if(translated!==value)el.setAttribute(key,translated)
}
function text(node:Node){
  const value=node.nodeValue
  if(!value||!value.trim())return
  const translated=localize(value)
  if(value!==translated)node.nodeValue=translated
}
function translateTree(el:Element){
  if(el.matches(skip))return
  for(const key of attrs)if(el.hasAttribute(key))attribute(el,key)
  for(const n of el.childNodes){
    if(n.nodeType===Node.TEXT_NODE)text(n)
    else if(n.nodeType===Node.ELEMENT_NODE)translateTree(n as Element)
  }
}
function slots(el:Element){
  if(el.hasAttribute('data-lang-slot'))mount(el)
  if(el.childElementCount)el.querySelectorAll('[data-lang-slot]').forEach(mount)
}
function observe(){
  const translate=lang!=='zh'
  slots(document.body)
  if(translate)translateTree(document.documentElement)
  const observer=new MutationObserver(changes=>{
    for(const change of changes){
      const node=change.target
      if(!node.isConnected)continue
      if(change.type==='childList'){
        for(const n of change.addedNodes){
          if(n.nodeType===Node.ELEMENT_NODE)slots(n as Element)
          if(!translate||!n.isConnected||n.parentElement?.closest(skip))continue
          if(n.nodeType===Node.ELEMENT_NODE)translateTree(n as Element)
          else if(n.nodeType===Node.TEXT_NODE)text(n)
        }
      }else if(change.type==='characterData'){
        if(!node.parentElement?.closest(skip))text(node)
      }else if(!(node as Element).closest(skip))attribute(node as Element,change.attributeName!)
    }
  })
  observer.observe(document.documentElement,{childList:true,subtree:true,...(translate?{characterData:true,attributeFilter:attrs}:{})})
}

export async function setupLanguage(view:string){
  if(lang!=='zh'){
    const earth=['map','earth','search','passport','expedition','guide','trials','cinema','challenge','preferences','favorites'].includes(view)
    const lists=['world','running','china','featured'].includes(view)
    const ride=view==='play'||view==='race'
    const mountain=!ride&&!earth&&!lists&&view!=='buddy'
    const data=await Promise.all([
      loadTable('shared',lang),
      view!=='buddy'?import('./places').then(m=>m.places):undefined,
      earth||lists?loadTable('earth',lang):undefined,
      ride?loadTable('ride',lang):undefined,
      mountain?loadTable('mountain',lang):undefined,
      mountain||view==='china'||view==='featured'?loadTable('stories',lang):undefined,
      !earth&&!lists&&view!=='buddy'?loadTable('trails',lang):undefined,
    ])
    for(const dictionary of data)if(dictionary)register(dictionary)
  }
  observe()
  document.getElementById('loader')?.removeAttribute('data-initial')
  // A shared link must keep the language even where localStorage is disabled.
  if(explicitLanguage){
    const keepLanguage=(event:Event)=>{
      const link=(event.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null
      if(!link||link.hasAttribute('download'))return
      const href=link.getAttribute('href')
      if(!href||!/^\/?\?/.test(href)||/[?&]lang=/.test(href))return
      link.href=languageURL(href)
    }
    for(const event of ['pointerdown','click','contextmenu'])document.addEventListener(event,keepLanguage,true)
  }
}
