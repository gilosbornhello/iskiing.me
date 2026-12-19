import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync,readdirSync } from 'node:fs'
import ts from 'typescript'
import { ride } from '../src/i18n/ride.ts'
import { trails } from '../src/i18n/trails.ts'
import { exhibitAreas,siteData } from './global-harness.mjs'

const han=/\p{Script=Han}/u
const slots=text=>(text.match(/\{[a-zA-Z0-9_]+\}/g)??[]).sort()

test('every ride string has four translations with matching placeholders',()=>{
  for(const dictionary of [ride,trails]){
    for(const [key,row] of Object.entries(dictionary)){
      assert.equal(row.length,4,key)
      for(const [index,value] of row.entries()){
        assert(value.trim(),key)
        if(index!==1)assert.doesNotMatch(value,han,key)
        assert.deepEqual(slots(value),slots(key),key)
      }
    }
  }
  for(const key in ride)if(key in trails)assert.deepEqual(ride[key],trails[key],key)
})

test('ride controls, accessibility labels, physics cues and tutorials have translation keys',()=>{
  const dir=new URL('../src/ride/',import.meta.url)
  const missing=new Set()
  for(const filename of readdirSync(dir).filter(file=>file.endsWith('.ts'))){
    const source=ts.createSourceFile(filename,readFileSync(new URL(filename,dir),'utf8'),ts.ScriptTarget.Latest)
    const visit=node=>{
      if(ts.isStringLiteralLike(node)&&han.test(node.text)&&!Object.hasOwn(ride,node.text)){
        missing.add(filename+' '+node.text)
      }
      node.forEachChild(visit)
    }
    visit(source)
  }
  assert.deepEqual([...missing],[])
})

test('Genting and every Chinese resort have translated Chinese run and lift labels',t=>{
  const yunding=JSON.parse(readFileSync(new URL('../public/resorts/yunding/atlas.json',import.meta.url)))
  const names=new Set()
  const requireName=name=>{if(han.test(name))names.add(name)}
  for(const {name} of [...yunding.routes,...yunding.lifts])requireName(name)
  const china=exhibitAreas.filter(area=>area.code==='CN')
  assert(china.length)
  for(const area of china){
    const data=siteData(area.id)
    for(const [,name] of [...data.r,...data.l])requireName(name)
  }
  t.diagnostic(china.length+' Chinese areas plus Genting, '+names.size+' distinct Chinese labels')
  assert.deepEqual([...names].filter(name=>!Object.hasOwn(trails,name)),[])
})
