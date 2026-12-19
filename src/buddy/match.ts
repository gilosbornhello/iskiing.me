import { text } from './copy'
import { button, chips, icon, identity } from './ui'
import type { BuddyDemo } from './model'
import type { Rider } from './trip'

type Pair = NonNullable<BuddyDemo['pair']>
function response(action:'response'|'answer'){
  return `<aside class="b-sim">
    <span>${text('peer')}</span>
    <div class="b-actions">
      ${button(action+'No','decline','plain')}
      ${button(action+'Yes','accept','dark','check')}
    </div>
  </aside>`
}

const detailKeys={
  turns:['turnsExperience','turnsPace','turnsRitual'],
  slow:['slowExperience','slowPace','slowRitual'],
  fast:['fastExperience','fastPace','fastRitual'],
} as const

function details(person:Rider,status:Pair['profile']){
  const title=`<h3>${icon(status==='available'?'check':'lock')}${text('details')}</h3>`
  if(!person.details||person.theme==='cafe')return title+`<p>${text('withheld')}</p>`
  if(status==='withdrawn')return title+`<p>${text('detailsGone')}</p>`
  if(status==='locked')return title+`<p>${text('listed')}</p>${button('checkout','pay','dark','ticket')}`
  const [experience,pace,ritual]=detailKeys[person.theme]
  return title+`<b class="b-badge">${text('paid')}</b><dl>
    <dt>${text('experience')}</dt><dd>${text(experience)}</dd>
    <dt>${text('pace')}</dt><dd>${text(pace)}</dd>
    <dt>${text('ritual')}</dt><dd>${text(ritual)}</dd>
  </dl>${button('withdrawProfile','withdrawDetails','text')}`
}

function exchange(person:Rider,grant:Pair['exchange']){
  const title=`<h3>${icon('chat')}${text('contact')}</h3>`
  switch(grant.status){
    case 'off':return title+`<b class="b-badge">${text('free')}</b><p>${text('chooseChannel')}</p>
      <div class="b-actions">${person.channels.map(channel=>button(channel,channel,'light','chat')).join('')}</div>`
    case 'waiting':return title+`<p><b>${text(grant.channel)}</b> · ${text('waitingShare')}</p>${response('answer')}${button('cancelShare','cancelShare','text')}`
    case 'refused':return title+`<p>${text('refused')}</p>`
    case 'open':{
      const id=(value:string)=>`<bdi dir="ltr">${grant.channel==='wechat'?'〈DEMO · '+value+'〉':'+•• ••• ••• •• '+value}</bdi>`
      return title+`<p>${text(grant.channel)} · ${text('exchanged')}</p>
        <div class="b-contact"><p>${text('mine')} ${id('A')}</p><p><bdi>${person.name}</bdi> ${id('B')}</p></div>
        <p>${text('warning')}</p>${button('cancelShare','undo','text')}`
    }
    case 'withdrawn':return title+`<p>${text('withdrawn')}</p>`
  }
}

export function match(pair:Pair){
  const {person,shared}=pair.suggestion
  return `<section class="b-result b-matched">
    <h2 tabindex="-1" id="b-match">${icon(pair.mutual?'match':'send',25)}${text(pair.mutual?'match':'waiting')}</h2>
    <section class="b-card">
      ${identity(person)}
      <div class="b-overlap">${text('shared')}${chips(shared)}</div>
      ${pair.mutual?'':`<p>${text('pending')}</p>${response('response')}`}
    </section>
    ${pair.mutual?`<section class="b-card" id="b-details">${details(person,pair.profile)}</section>
      <section class="b-card" id="b-contact">${exchange(person,pair.exchange)}</section>`:''}
    ${button('end',pair.mutual?'end':'cancelInvite','text')}
  </section>`
}
