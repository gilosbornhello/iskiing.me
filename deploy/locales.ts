import type { Plugin } from 'vite'
import { shared } from '../src/i18n/shared.ts'
import { mountain } from '../src/i18n/mountain.ts'
import { ride } from '../src/i18n/ride.ts'
import { trails } from '../src/i18n/trails.ts'
import { earth } from '../src/i18n/earth.ts'
import { guide } from '../src/i18n/guide.ts'
import { stories } from '../src/i18n/stories.ts'

/** Transform only the lazy loader. Keeping the dictionaries as regular TS
 * modules lets the compiler and QA verify every translation before publishing.
 * The generated imports are content-hashed by Vite and share its cache rules. */
export function dictionaries():Plugin{
  const modules=new Map<string,string>()
  return {
    name:'iskiing-language-split',apply:'build',enforce:'pre',
    transform(_code,id){
      if(!id.endsWith('/src/i18n/tables.ts'))return
      const keys=[]
      for(const [view,table] of Object.entries({shared,mountain,ride,trails,earth,guide,stories})){
        for(const [index,language] of ['en','ja','es','ar'].entries()){
          const name='lang-'+view+'-'+language
          const path='virtual:'+name
          const data=Object.fromEntries(Object.entries(table).map(([key,row])=>[key,row[index]]))
          modules.set(path,'export default '+JSON.stringify(data))
          keys.push(JSON.stringify(view+'-'+language)+':()=>import('+JSON.stringify(path)+').then(m=>m.default)')
        }
      }
      return 'const load={'+keys.join(',')+'}\nexport function loadTable(view,lang){return load[view+"-"+lang]()}'
    },
    resolveId(id){if(modules.has(id))return '\0'+id},
    load(id){if(id.startsWith('\0'))return modules.get(id.slice(1))},
  }
}
