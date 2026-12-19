import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {mountain} from '../src/i18n/mountain.ts'
import {mappedStops,villageFile} from '../src/data/series.ts'
import {compact} from '../src/lodge/domain.ts'
import {fold} from '../src/ui/labels.ts'

const han=/\p{Script=Han}/u
const placeholders=value=>(value.match(/\{\w+\}/g)??[]).sort()

function checkRow(key,values){
  assert.equal(values.length,4,key)
  for(const [column,value] of values.entries()){
    assert(value.trim(),key)
    if(column!==1)assert.doesNotMatch(value,han,key)
    assert.deepEqual(placeholders(value),placeholders(key),key)
  }
}

test('mountain UI has four translations with matching values for every template',()=>{
  for(const [key,values] of Object.entries(mountain))checkRow(key,values)
})

test('all place categories in the public maps have translations',()=>{
  const types=new Set()
  for(const id of mappedStops){
    const file=new URL('../public'+villageFile(id),import.meta.url)
    for(const row of JSON.parse(readFileSync(file,'utf8')).places??[])types.add(row[3])
  }
  assert(types.size)
  assert.deepEqual([...types].filter(type=>!Object.hasOwn(mountain,type)),[])
})

test('each lazy resort guide translates its display names, notes and citations',async t=>{
  const dir=new URL('../src/lodge/stops/',import.meta.url)
  const guides=readdirSync(dir).filter(file=>file.endsWith('.ts'))
  let items=0,phrases=0
  for(const file of guides){
    const {default:guide,translations}=await import(new URL(file,dir))
    const copy=[guide.headline,guide.lead,guide.tips]
    // The original terminal names and external map queries are lookup keys.
    for(const item of guide.items)copy.push(item.title,item.location,item.note)
    for(const item of [guide,...guide.items]){
      for(const ref of item.refs)if(Array.isArray(ref))copy.push(ref[0])
    }
    const keys=new Set(copy.filter(value=>han.test(value)))
    assert.deepEqual(new Set(Object.keys(translations)),keys,file)
    for(const key of keys)checkRow(key,translations[key])
    items+=guide.items.length
    phrases+=keys.size
  }
  assert(items>0)
  t.diagnostic(guides.length+' guides, '+items+' places, '+phrases+' phrases')
})

test('resort and flat-map searches ignore Latin accents and optional Arabic marks',()=>{
  for(const search of [compact,fold]){
    assert.equal(search('Fjällgården'),search('Fjallgarden'))
    assert.equal(search('دوّار الشمس'),search('دوار الشمس'))
    assert.equal(search('تـزلّج'),search('تزلج'))
    assert.notEqual(search('8C'),search('8D'))
  }
})
