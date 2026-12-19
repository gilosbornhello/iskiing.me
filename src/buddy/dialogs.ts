import { lang, locales, tags } from '../i18n/core'
import { draftText, text, type Key } from './copy'
import { button, chips, icon } from './ui'
import { interests, levels, resorts, slots, type Suggestion, type Trip, type Channel, type Interest } from './trip'
import { reasons } from './model'

export type Modal=
  | {type:'edit'|'reset'|'end'|'checkout'}
  | {type:'invite',suggestion:Suggestion}
  | {type:'report',id:string}
  | {type:'contact',channel:Channel}

function select(name:Key,items:readonly Key[],selected?:string){
  return `<label class="b-field"><span>${text(name)}</span>
    <select name="${name}">${items.map(key=>`<option value="${key}" ${key===selected?'selected':''}>${text(key)}</option>`).join('')}</select>
  </label>`
}

function editForm(trip:Trip){
  return `<p>${text('simTrip')}</p>
    ${select('resort',resorts,trip.resort)}
    ${select('slot',slots,trip.slot)}
    <div class="b-form-row">${select('level',levels,trip.level)}${select('language',locales,trip.language)}</div>
    <fieldset><legend>${text('interests')} <small>${text('choose')}</small></legend>
      <div class="b-interest">${interests.map(key=>`<label>
        <input name="tag" type="checkbox" value="${key}" ${trip.interests.includes(key)?'checked':''}>
        <span>${icon(key,16)}${text(key)}</span></label>`).join('')}</div>
    </fieldset>`
}

const drafts={
  carving:'askCarving',photos:'askPhotos',views:'askViews',coffee:'askCoffee',practice:'askPractice',
} as const satisfies Record<Interest,Key>

function invitation({person,shared}:Suggestion,trip:Trip){
  const key=drafts[shared[0]]
  return `<div class="b-letter">
    <b><bdi>${person.name}</bdi></b>
    <p lang="${tags[trip.language]}" dir="auto">${draftText(key,trip.language)}</p>
    ${lang===trip.language?'':`<small>${text(key)}</small>`}
    <p>${text(trip.resort)} · ${text(trip.slot)}</p>
    <div class="b-overlap">${text('shared')}${chips(shared)}</div>
  </div>`
}

function agreement(key:Key){
  return `<label class="b-check"><input name="agree" type="checkbox"><span>${text(key)}</span></label>`
}
function markup(title:Key,body:string,label:Key,secondary?:Key){
  return `<header><h2 id="b-dialog-title">${text(title)}</h2>
    <button type="button" data-b="cancel" class="b-icon" aria-label="${text('close')}">${icon('close',22)}</button>
  </header>
  <div class="b-form">${body}</div>
  <footer class="b-actions">${secondary?button('block',secondary):button('cancel','cancel')}
    ${button('confirm',label,'accent','','id="b-confirm"')}</footer>`
}

export function dialog(modal:Modal,trip:Trip){
  switch(modal.type){
    case 'edit':return markup('edit',editForm(trip),'save')
    case 'reset':return markup('reset',`<p>${text('resetHint')}</p>`,'reset')
    case 'end':return markup('end',`<p>${text('endHint')}</p>`,'end')
    case 'report':return markup('report',`<p>${text('blockHint')}</p>${select('reason',reasons)}`,'reportBlock','block')
    case 'invite':return markup('confirm',invitation(modal.suggestion,trip)+agreement('youControl'),'send')
    case 'checkout':return markup('purchase',`<strong>${text('samplePrice')}</strong>
      <p>${text('listed')}</p><p>${text('scopePay')}</p>`,'simulatePay')
    case 'contact':return markup('contact',`<strong>${text(modal.channel)}</strong>
      <p>${text(modal.channel==='wechat'?'wechatTerms':'whatsappTerms')}</p>${agreement('consent')}`,'request')
  }
}
export function checkDialog(el:HTMLDialogElement){
  const tags=el.querySelectorAll<HTMLInputElement>('[name=tag]')
  const picked=Array.from(tags).filter(i=>i.checked).length
  for(const input of tags)input.disabled=!input.checked&&picked>=3
  const check=el.querySelector<HTMLInputElement>('[name=agree]')
  el.querySelector<HTMLButtonElement>('#b-confirm')!.disabled=check?!check.checked:tags.length>0&&(picked===0||picked>3)
}
export function readTrip(el:HTMLDialogElement):Trip{
  const field=(name:string)=>el.querySelector<HTMLSelectElement>('select[name='+name+']')!.value
  return {
    resort:resorts.find(key=>key===field('resort'))!,slot:slots.find(key=>key===field('slot'))!,
    language:locales.find(key=>key===field('language'))!,level:levels.find(key=>key===field('level'))!,
    interests:interests.filter(key=>el.querySelector<HTMLInputElement>('input[value='+key+']')?.checked),
  }
}
