import { text } from './copy'
import { button, chips, icon, identity } from './ui'
import type { BuddyDemo } from './model'
import type { Trip, Suggestion } from './trip'
import slope from '../earth/media/tour.webp'

export function itinerary(trip:Trip,editable:boolean){
  return `<aside class="b-side">
    <div class="b-ticket">
      <div class="b-cover"><img src="${slope}" width="544" height="285" alt=""><b>${icon('ticket',16)}${text('trip')}</b></div>
      <section class="b-prefs">
        <div><h2>${text(trip.resort)}</h2>
        ${editable?button('edit','edit','text','edit'):''}</div>
        <p>${icon('date',16)}${text(trip.slot)}</p>
        <p>${icon('globe',16)}${text(trip.language)} · ${text(trip.level)}</p>
        ${chips(trip.interests)}
      </section>
    </div>
    <section class="b-explain"><h2>${icon('shield',19)}${text('safety')}</h2><p>${text('privacy')}</p></section>
  </aside>`
}

function profile({person,sameLevel,shared}:Suggestion,agent:boolean){
  const id=`data-id="${person.id}"`
  return `<article class="b-card" data-rider="${person.id}">
    ${identity(person)}
    <p class="b-quote">${text(person.theme)}</p>
    <div class="b-choice">
      <div class="b-overlap"><span class="b-sr">${text('shared')}</span>${chips(shared)}
        ${sameLevel?`<span>${icon('check',15)}${text('same')}</span>`:''}</div>
      <div class="b-actions">${button('skip','skip','plain','',id)}${agent?button('invite','draft','dark','pen',id):button('invite','invite','dark','send',id)}</div>
    </div>
  </article>`
}

function consent(){
  return `<section class="b-card b-scope">
    <h2>${text('agentTitle')}</h2>
    <p>${icon('ticket')}${text('scopeRead')}</p>
    <p>${icon('pen')}${text('scopeDraft')}</p>
    <p>${icon('limit')}${text('scopeLimit')}</p>
    <small>${text('scopeExpiry')}</small>
    <div class="b-actions">${button('cancelAgent','cancel')}${button('grant','grant','accent','agent')}</div>
  </section>`
}
export function discover(session:BuddyDemo){
  const choices=session.suggestions,agent=session.mode==='agent'
  return `<section class="b-result">
    <div class="b-mode" role="group" aria-label="${text('method')}">
      ${button('manual','manual','tab','manual',`aria-pressed="${session.mode==='manual'}"`)}
      ${button('agent','agent','tab','agent',`aria-pressed="${session.mode!=='manual'}"`)}
    </div>
    ${session.mode==='consent'?consent():`
      <div class="b-summary"><h2>${text(agent?'active':'nearby')} <span>${choices.length}</span></h2>
        ${agent?button('revoke','revoke','text'):''}</div>
      <p class="b-why">${text(agent?'agentHint':'criteria')}</p>
      ${choices.map(item=>profile(item,agent)).join('')||`
        <div class="b-card b-empty">${icon('filter',30)}<h3>${text('empty')}</h3><p>${text('emptyHint')}</p>
          <div class="b-actions">${button('sample','defaultTrip')}${button('edit','edit','dark','edit')}</div>
        </div>`}
      ${session.canRestore?button('restore','restore','text','reset'):''}`}
  </section>`
}
