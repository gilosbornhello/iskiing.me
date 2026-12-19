import type { Lexicon, Language } from './core'

/** Vite's release build splits these tables into one file per screen and
 * language. Keep whole rows in development so edits use normal hot reload. */
const tables={
  shared:()=>import('./shared').then(m=>m.shared),
  mountain:()=>import('./mountain').then(m=>m.mountain),
  ride:()=>import('./ride').then(m=>m.ride),
  trails:()=>import('./trails').then(m=>m.trails),
  earth:()=>import('./earth').then(m=>m.earth),
  guide:()=>import('./guide').then(m=>m.guide),
  stories:()=>import('./stories').then(m=>m.stories),
}
export function loadTable(table:keyof typeof tables,_language:Language):Promise<Lexicon|Record<string,string>>{
  return tables[table]()
}
