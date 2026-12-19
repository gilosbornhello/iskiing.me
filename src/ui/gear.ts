import { Rider, type Gear } from '../scene/motion'
import type { Guest } from '../scene/traffic'
import { icon } from './icons'
import { t } from '../i18n/core'

export const gearLabel = {board:'单板',skis:'双板',auto:'线路预设'} as const

/** One live selector. Keep it mounted through exhibition cuts and move it
 * back to the follow panel when leaving the exhibition on a skier. */
export class GearSelector {
  readonly el=document.createElement('div')
  private readonly board:HTMLButtonElement
  private readonly skis:HTMLButtonElement
  private readonly reset:HTMLButtonElement
  constructor(){
    this.el.id='gear'
    this.el.setAttribute('role','group')
    this.el.setAttribute('aria-label','切换滑雪板')
    this.el.innerHTML=`
      <button type="button" data-action="board" aria-pressed="false">${icon('board',18)}单板</button>
      <button type="button" data-action="skis" aria-pressed="false">${icon('skis',18)}双板</button>
      <button type="button" data-action="auto-gear" aria-label="还原线路预设板型" title="恢复各条线路的预设板型（Shift + B）">${icon('reset',14)}还原</button>`
    const buttons=this.el.querySelectorAll('button')
    this.board=buttons[0]
    this.skis=buttons[1]
    this.reset=buttons[2]
  }

  place(parent:HTMLElement|null,subject:Guest|null,preference:Gear){
    if(!parent){this.el.remove();return}
    if(this.el.parentElement!==parent)parent.append(this.el)
    const riding=subject instanceof Rider
    const current=riding?(subject.board?'board':'skis'):preference
    const when=riding?'切换为{gear}（B 切换）':'下个滑行镜头使用{gear}（B 切换）'
    this.el.setAttribute('aria-label',t(riding?'切换滑雪板':'选择下个滑行镜头的雪板'))
    for(const [key,b] of [['board',this.board],['skis',this.skis]] as const){
      b.setAttribute('aria-pressed',String(current===key))
      b.title=t(when,{gear:t(gearLabel[key])})
    }
    this.reset.disabled=preference==='auto'
  }
}

