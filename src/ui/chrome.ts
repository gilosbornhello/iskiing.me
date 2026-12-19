import { wordmark } from '../brand'
import { localize, t } from '../i18n/core'
import { display } from './labels'
import { levels, resort, isPublic, type Level, type Atlas } from '../data/resorts'
import { icon, type Glyph } from './icons'

export function action(id:string,desc:string,glyph:Glyph,css='',size=20) {
  desc=display(desc)
  return `<button class="icon-button ${css}" type="button" aria-label="${desc}" title="${desc}" data-action="${id}">${icon(glyph,size)}</button>`
}

export function mark(level:Level) {
  return `<i aria-hidden="true" class="mark ${levels[level].symbol}" style="--trail:${levels[level].color}"></i>`
}
export const $=<T extends HTMLElement=HTMLElement>(selector:string) => document.querySelector<T>(selector)!
export const button=(name:string)=>$<HTMLButtonElement>('button[data-action="'+name+'"]')

const control=(id:string,glyph:Glyph,text:string)=>
  `<button class="mode" data-action="${id}" aria-pressed="${id==='home'}">${icon(glyph,21)}<span>${t(text)}</span></button>`

export function mountChrome(atlas:Atlas) {
  const counts=[atlas.routes.filter(isPublic).length,atlas.lifts.filter(l=>l.id!=='T').length]
  $('#interface').innerHTML=`
    <header class="mast">
      <div class="identity">
        <button class="wordmark" data-action="brand" aria-label="iskiing.me 返回雪场全景">
          ${wordmark()}
        </button>
        <b aria-hidden="true"></b>
        <button class="library" data-action="library" aria-haspopup="dialog" aria-label="雪场图鉴"><span>雪场图鉴</span> ${icon('down',15)}</button>
      </div>
      <div class="utilities">
        <button class="weather glass" data-action="weather" aria-label="日间，切换光照与天气" aria-expanded="false">${icon('sun',19)}<span>日间</span>${icon('down',15)}</button>
        ${action('sound','开启环境音','mute','glass')}
        ${action('full','进入全屏','expand','glass',19)}
        ${action('info','操作说明与数据来源','info','glass')}
      </div>
    </header>
    <section class="intro" aria-labelledby="title">
      <p class="location">${icon('pin',15)}<span>${display(resort.region)}${resort.simulation?' · '+t(resort.simulation==='air'?'模拟飞行与雪线':'模拟雪线'):''}</span></p>
      <h1 id="title">${display(resort.name)}</h1>
      <p class="english" lang="en" dir="ltr" ${localize(resort.name).toLowerCase()===resort.english.toLowerCase()?'hidden':''}>${resort.english}</p>
      <div class="facts"><span><strong>${counts[0]}</strong> ${t(resort.id==='yunding'?'条编号雪道':'段雪道')}</span><i></i><span><strong>${counts[1]}</strong> ${t(resort.id==='yunding'?'条索道':resort.simulation==='air'?'条模拟航线':'条上山线')}</span><i></i><span><strong dir="ltr">1 ∶ ${resort.scale}</strong></span></div>
      <div class="open-index glass">
        <button data-action="index" aria-label="打开雪道索引">${icon('map',18)}雪道索引</button>
        <button data-action="screening" title="${t('自动循环展播 {n} 个镜头',{n:resort.show.length})}">${icon('play',15)}自动展播</button>
      </div>
    </section>
    <div class="side-tools" role="group" aria-label="视角和图层">
      <button class="bearing glass" data-action="north" title="正北朝上" aria-label="正北朝上">
        <svg width="44" height="44" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-dasharray="1 4.498" stroke-width="2"/>
          <g id="needle">
            <text x="24" y="12.2" text-anchor="middle" fill="currentColor" font-size="8.5" font-weight="800">N</text>
            <path d="M24 13 18.7 28 24 25.4 29.3 28Z" fill="#fb5039"/>
            <path d="M24 38 18.7 28 24 25.4 29.3 28Z" fill="#94a9bb"/>
          </g>
        </svg>
      </button>
      <div class="zoom glass">${action('in','放大','plus','',22)}<i></i>${action('out','缩小','minus','',22)}</div>
      ${action('reset','重置视角','reset','glass')}
      ${action('spin','自动旋转','rotate','glass',22)}
      ${action('layers','图层与显示比例','layers','glass')}
    </div>
    <section class="legend" aria-label="按难度查看雪道">
      ${(['easy','intermediate','advanced','park'] as const).filter(k=>atlas.routes.some(r=>r.level===k)).map(k=>`<button data-level="${k}" aria-pressed="false">${mark(k)}${k==='park'?'竞技':levels[k].title}</button>`).join('')}
    </section>
    <nav class="dock glass" aria-label="浏览方式与动画">
      <div class="transport">
        ${action('play','暂停动画','pause','toggle',17)}
        <button class="speed" data-action="speed" title="切换模拟速度" aria-label="模拟速度 1 倍">1×</button>
      </div>
      <b></b>
      ${control('home','box','全景')}
      ${control('ski','skier','跟滑')}
      ${control('ride','cable',resort.simulation==='air'?'飞行':atlas.lifts.every(l=>l.surface)?'上山':'缆车')}
      ${control('tour','video','巡游')}
    </nav>
    <section id="story" hidden>
      <div class="story-brand">${wordmark()}<span id="chapter"></span></div>
      <div class="story-title"></div><p class="story-detail"></p>
    </section>
    <aside id="peek" aria-label="雪道与索道" hidden></aside>
    <aside id="follow" aria-label="当前镜头" hidden></aside>
    <aside id="popup" class="glass" hidden></aside>
    <div id="hint" hidden></div>
    <div class="caption"><div id="scale"></div><div class="credits"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a><span> · </span><button data-action="data">数据来源</button></div></div>
    <dialog id="modal" aria-labelledby="modalHeading"></dialog>
    <div id="tip" aria-hidden="true" hidden></div>
  `
}
