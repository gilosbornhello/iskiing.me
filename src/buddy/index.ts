import { pageTitle, wordmark, nameEn } from '../brand'
import { explicitLanguage, lang } from '../i18n/core'
import { supportDialog } from '../mobile'
import { text, type Key } from './copy'
import { button, icon } from './ui'
import { newTrip } from './trip'
import { BuddyDemo, reasons } from './model'
import { discover, itinerary } from './discover'
import { match } from './match'
import { checkDialog, dialog, readTrip, type Modal } from './dialogs'
import './style.css'

/** Direct-link prototype. Refresh, language switch or leaving the page
 * destroys the fictional trip. Nothing is posted, copied or persisted. */
export async function openBuddy(){
  const root=document.getElementById('exhibit')!
  const loader=document.getElementById('loader')!
  document.title=pageTitle(text('title'))
  document.body.dataset.app='buddy'
  document.body.dataset.view='buddy'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content','#091c30')
  root.setAttribute('aria-label',text('title'))
  for(const el of Array.from(root.children))if(el!==loader)el.remove()
  const hub=document.createElement('div')
  hub.className='b-hub'
  hub.setAttribute('data-no-i18n','')
  hub.innerHTML=`<header class="b-bar">
    <a class="b-home" href="?view=earth${explicitLanguage?'&amp;lang='+lang:''}" aria-label="${nameEn} · ${text('home')}">${icon('back',20)}${wordmark()}</a>
    <div data-lang-slot></div>
  </header>
  <div class="b-page">
    <div class="b-heading">
      <h1 tabindex="-1">${text('title')}</h1>
      ${button('reset','reset','text','reset')}
    </div>
    <p class="b-notice"><b>${text('demo')}</b> ${text('notice')}</p>
    <div class="b-status" role="status"></div>
    <div id="b-session"></div>
  </div>
  <dialog aria-labelledby="b-dialog-title" class="b-dialog"></dialog>`
  root.append(hub)
  const view=hub.querySelector<HTMLElement>('#b-session')!
  const status=hub.querySelector<HTMLElement>('.b-status')!
  const sheet=hub.querySelector<HTMLDialogElement>('dialog')!
  supportDialog(sheet)
  let session=new BuddyDemo(lang)
  let opened:Modal|undefined
  let trigger:HTMLButtonElement|undefined
  function render(focus?:string,note?:Key){
    view.innerHTML=itinerary(session.trip,!session.pair)+(session.pair?match(session.pair):discover(session))
    status.textContent=note?text(note):''
    if(focus){
      const target=hub.querySelector<HTMLElement>(focus)??hub.querySelector<HTMLElement>('h1')!
      if(target.tabIndex<0)target.tabIndex=-1
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'nearest'})
    }
  }
  function open(modal:Modal,button:HTMLButtonElement){
    trigger=button
    opened=modal
    sheet.innerHTML=dialog(modal,session.trip)
    checkDialog(sheet)
    sheet.showModal()
    sheet.scrollTop=0
    document.body.classList.add('b-modal-open')
    sheet.querySelector<HTMLElement>('button')?.focus()
  }
  sheet.addEventListener('close',()=>{
    if(sheet.open)return
    opened=undefined
    document.body.classList.remove('b-modal-open')
    sheet.replaceChildren()
    if(trigger?.isConnected)trigger.focus({preventScroll:true})
    trigger=undefined
  })
  sheet.addEventListener('change',()=>checkDialog(sheet))
  sheet.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return
    const stops=sheet.querySelectorAll<HTMLElement>('button:enabled, select:enabled, input:enabled')
    const first=stops[0],last=stops[stops.length-1]
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  })

  function confirm(modal:Modal,blockOnly:boolean){
    const agreed=!!sheet.querySelector<HTMLInputElement>('[name=agree]')?.checked
    let focus='h1',note:Key|undefined
    switch(modal.type){
      case 'reset':session=new BuddyDemo(lang);break
      case 'edit':
        if(session.mode==='agent')note='revoked'
        session.edit(readTrip(sheet));break
      case 'invite':
        session.confirmInvite(modal.suggestion.person.id,agreed)
        focus='#b-match';break
      case 'checkout':session.unlock();focus='#b-details';break
      case 'contact':session.propose(modal.channel,agreed);focus='#b-contact';break
      case 'report':{
        const reason=sheet.querySelector<HTMLSelectElement>('select')!.value
        session.block(modal.id,blockOnly?undefined:reasons.find(r=>r===reason))
        note=blockOnly?'blocked':'reported'
        break
      }
      case 'end':session.end();note='ended';break
    }
    trigger=undefined
    sheet.close()
    render(focus,note)
  }

  hub.addEventListener('click',e=>{
    const action=(e.target as Element).closest<HTMLButtonElement>('button[data-b]')
    if(!action||action.disabled)return
    const {b,id=''}=action.dataset
    if(sheet.open&&opened){
      if(b==='cancel')sheet.close()
      else if(b==='confirm'||b==='block')confirm(opened,b==='block')
      return
    }
    const list='.b-summary h2'
    switch(b){
      case 'reset':case 'edit':case 'checkout':return open({type:b},action)
      case 'manual':case 'revoke':case 'cancelAgent':{
        const active=session.mode==='agent'
        session.revoke()
        return render('[data-b=manual]',active?'revoked':undefined)
      }
      case 'agent':session.delegate();return render('[data-b=agent]')
      case 'grant':session.authorize();return render(list)
      case 'restore':session.restore();return render(list)
      case 'sample':session.edit(newTrip(lang));return render('h1')
      case 'skip':session.skip(id);return render(list)
      case 'invite':{
        const suggestion=session.suggestions.find(row=>row.person.id===id)
        if(suggestion)open({type:'invite',suggestion},action)
        return
      }
      case 'report':return open({type:b,id},action)
      case 'responseNo':session.respond(false);return render('h1','declined')
      case 'responseYes':session.respond(true);return render('#b-match')
      case 'wechat':case 'whatsapp':return open({type:'contact',channel:b},action)
      case 'answerNo':case 'answerYes':session.answer(b==='answerYes');return render('#b-contact')
      case 'cancelShare':session.withdraw();return render('#b-contact')
      case 'withdrawProfile':session.withdrawProfile();return render('#b-details')
      case 'end':
        if(session.pair?.mutual)return open({type:b},action)
        session.end()
        return render('h1','ended')
    }
  })
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return
    if(sheet.open)sheet.close()
    session=new BuddyDemo(lang)
    render('h1')
  })
  render()
  loader.hidden=true
  document.body.dataset.ready='true'
}
