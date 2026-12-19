import test from 'node:test'
import assert from 'node:assert/strict'
import { shared } from '../src/i18n/shared.ts'
import { earth } from '../src/i18n/earth.ts'
import { guide } from '../src/i18n/guide.ts'
import { trails } from '../src/i18n/trails.ts'
import { stories } from '../src/i18n/stories.ts'
import { stories as programmes } from '../src/data/stories.ts'
import { locales, supported } from '../src/i18n/core.ts'

const slots=value=>[...new Set(value.match(/\{\w+\}/g)??[])].sort()
for(const [screen,copy] of Object.entries({shared,earth,guide,trails,stories})){
  test(screen+' translations preserve each template field in all languages',()=>{
    for(const [key,values] of Object.entries(copy)){
      assert.equal(values.length,locales.length-1,key)
      for(const [column,text] of values.entries()){
        assert(text.trim(),key)
        assert.deepEqual(slots(text),slots(key),key)
        if(locales[column+1]!=='ja')assert.doesNotMatch(text,/\p{Script=Han}/u,key)
      }
    }
  })
}

test('all five featured collections and the linked resort have localized story captions',()=>{
  for(const [id,p] of Object.entries(programmes))assert(Object.hasOwn(stories,p.title),id+' '+p.title)
})

test('regional, WeChat and unsupported language tags',()=>{
  assert.deepEqual(['zh-Hant','EN_au','ja-JP','es-419','ar-EG'].map(supported),locales)
  for(const tag of [undefined,null,'','fr','javascript','__proto__','constructor','zz-ES'])assert.equal(supported(tag),undefined)
})
