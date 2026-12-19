import { fieldLinks } from '../data/field-links'
import { lang, localize } from '../i18n/core'
import { stories, circuits } from '../data/stories'
import { difficulties, km, meters, type Directory, type Line } from './domain'
import type { Place } from './places'
import { data, esc, external, glyph, placeGlyph } from './widgets'

function lineButton(line: Line, flight: boolean) {
  const lift = line.level === 'lift'
  const label = lift ? (flight ? '模拟飞行' : line.type) : difficulties[line.difficulty]
  const info = [label,km(line.distance),(lift?'↑ ':'↓ ')+meters(line.drop)].join(' · ')
  return `<button type="button" ${data('pick',line.key)}>
    ${glyph(lift ? flight ? 'navigate' : 'cable' : 'mountain',18)}
    <span><b>${esc(line.label)}</b><small>${esc(info)}</small></span>${glyph('right',15)}
  </button>`
}

function landmarks(places: Place[]) {
  const pins=places.filter(p=>p.osm && p.id.startsWith('map-'))
  const chosen: Place[]=[]
  for(const pin of pins){
    if(chosen.some(p=>p.kind===pin.kind))continue
    chosen.push(pin)
    if(chosen.length===3)break
  }
  if(!chosen.length)return ''
  return `<h3>在图上找</h3><div class="lod-picks">${chosen.map(p=>
    `<button type="button" ${data('place',p.id)}>
      ${glyph(placeGlyph[p.kind],18)}<span><b>${esc(p.title)}</b><small>${esc(p.location)}</small></span>${glyph('right',15)}
    </button>`).join('')}</div>`
}

/** Shown only in the guide. Both routes are taken from this mountain's
 * programmed circuit. Leave the ski area's live information on its own site. */
export function spotlight(dir:Directory,places:Place[]) {
  const story=stories[dir.id]
  if(!story)return ''
  const [run,lift]=circuits[dir.id]
  const flight=dir.site?.area.simulation==='air'
  const source=fieldLinks[dir.id]
  const legs=[dir.lines.get('L'+lift),dir.lines.get(run)].filter((l):l is Line=>!!l)
  const note=flight?'这里的飞行接驳和雪线均为模拟，不代表实际航线或可滑范围。':
    dir.site?.area.simulation==='tow'?'站点来自拖牵轨迹，雪线按山形模拟。':''
  return `<section class="lod-spotlight" aria-label="本场环游">
    <h3>${esc(story.english)}</h3><p>${esc(localize(story.title))}${lang==='zh'||lang==='ja'?'。':'. '}${localize(note)}</p>
    <div class="lod-picks">${legs.map(line=>lineButton(line,flight)).join('')}</div>
    <div class="lod-links">
      <a class="lod-link lod-circuit" href="?view=loop&amp;resort=${esc(dir.id)}&amp;paused=0">${glyph('play',14)}看自动环游</a>
      ${source?external(source[1],source[0]):''}
    </div>
    ${landmarks(places)}
  </section>`
}
