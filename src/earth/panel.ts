import { nameZh, pageTitle } from '../brand'
import './panels.css'
import { icon } from './symbols'
import type { Portal } from './index'
import { passport, expedition, challenge } from './passport'
import { trials, cinema, guide } from './showroom'

/** All transient panels use the same lifetime. Detaching one also cancels its
 * pending updates so a late search, map or video cannot replace the next. */
export class Surface{
  readonly root:HTMLElement
  readonly page:string
  readonly portal:Portal
  readonly abort=new AbortController()
  readonly el:HTMLElement
  ready:Promise<void>=Promise.resolve()
  private jobs:Array<()=>void>=[]
  constructor(root:HTMLElement,page:string,portal:Portal,el:HTMLElement){
    this.root=root
    this.page=page
    this.portal=portal
    this.el=el
  }
  get closed(){return this.abort.signal.aborted}
  onExit(job:()=>void){this.jobs.push(job)}
  close(){
    this.abort.abort()
    for(const job of this.jobs.splice(0))job()
    this.root.remove()
  }
  focus(selector:string){
    this.el.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
  }
  busy(hint:string){
    this.el.innerHTML='<div class="p-busy" role="status"><i></i><strong></strong></div>'
    this.el.querySelector('strong')!.textContent=hint
  }
  failed(error:unknown){
    if(this.closed)return
    console.warn(error)
    this.el.innerHTML='<div class="p-busy">网络有些慢，暂时没能读到资料。<button class="p-main">再试一次</button><button class="p-line" data-action="dismiss">回到地球</button></div>'
    this.el.querySelector('button')!.onclick=()=>this.portal.open(this.page,Object.fromEntries(this.portal.settings))
  }
}
const titles:Record<string,string>={
  passport:'我的雪季',preferences:'滑行设置',favorites:'我的收藏',expedition:'环球巡游',guide:'地图与玩法',
  trials:'精选试滑',cinema:'雪景影厅',map:'全球雪场地图',search:'搜索雪场',challenge:'旗门冲刺'
}
export function showPanel(node:HTMLElement,page:string,portal:Portal){
  const title=titles[page]||nameZh
  document.title=pageTitle(titles[page])
  const root=document.createElement('div')
  root.className='p-screen p-'+page
  root.innerHTML=`<section class="p-frame" role="dialog" aria-modal="true" aria-label="${title}" tabindex="-1">
    <header class="p-head" ${page==='map'?'hidden':''}>
      <h2>${title}</h2>
      <div data-lang-slot></div>
      <button class="p-icon" data-action="audio" aria-label="背景音乐">${icon('music')}</button>
      <button class="p-icon" data-action="dismiss" aria-label="关闭">${icon('close')}</button>
    </header>
    <div class="p-body"></div>
  </section>`
  node.replaceChildren(root)
  const frame=root.querySelector<HTMLElement>('.p-frame')!
  const panel=new Surface(root,page,portal,frame.querySelector('.p-body')!)
  frame.focus({preventScroll:true})
  root.onclick=e=>{if(e.target===root)portal.close()}
  root.onkeydown=e=>{
    if(e.key!=='Tab')return
    const focusable=[...frame.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], select, video[controls], input:not(:disabled), [tabindex="0"]')].filter(el=>el.getClientRects().length&&!el.closest('[inert]'))
    const first=focusable[0],last=focusable[focusable.length-1]
    if(e.shiftKey&&(document.activeElement===first||document.activeElement===frame)){e.preventDefault();last?.focus()}
    if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
  }
  switch(page){
    case 'passport':case 'preferences':case 'favorites':passport(panel);break
    case 'expedition':expedition(panel);break
    case 'challenge':challenge(panel);break
    case 'trials':trials(panel);break
    case 'guide':guide(panel);break
    case 'cinema':cinema(panel);break
    case 'search':case 'map':
      if(page==='map')frame.querySelector<HTMLElement>('.p-head')!.hidden=false
      panel.busy(page==='map'?'正在绘制全球雪区':'正在整理雪场目录')
      panel.ready=import('./directory').then(m=>{if(!panel.closed)return m.directory(panel)}).catch(e=>panel.failed(e))
      break
    default:panel.failed(new Error('未知页面'))
  }
  return panel
}
