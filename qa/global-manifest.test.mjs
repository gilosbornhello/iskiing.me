/** Public file audit. Point ISKIING_GLOBAL_OUTPUT at a staging export to
 * validate it before it replaces the published snapshot. */
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root=process.env.ISKIING_GLOBAL_OUTPUT || fileURLToPath(new URL('../public/global/',import.meta.url))
const read=name=>readFileSync(resolve(root,name))
const manifest=JSON.parse(read('manifest.json'))
const catalog=JSON.parse(read('catalog.json'))
const transport=JSON.parse(read('transport/index.json'))

test('the exported inventory covers every asset and matches its SHA-256',()=>{
  const inventory=new Set(['manifest.json'])
  const verify=(path,{bytes,sha256})=>{
    assert.ok(!inventory.has(path),'Repeated file '+path)
    const file=read(path)
    assert.equal(file.length,bytes,path)
    assert.equal(createHash('sha256').update(file).digest('hex'),sha256,path)
    inventory.add(path)
  }
  for(const [file,entry] of Object.entries(manifest.shared))verify(file,entry)
  const entries=[catalog.featured,...catalog.areas]
  assert.deepEqual(manifest.files.map(r=>r[0]),entries.map(a=>a.id))
  for(const [id,bytes,sha256,thumb,previewHash] of manifest.files){
    verify('sites/'+id+'.bin',{bytes,sha256})
    verify('traces/'+id+'.bin',{bytes:thumb,sha256:previewHash})
  }
  for(const [scope,spec] of Object.entries(transport.scopes)){
    verify('transport/'+(scope==='*'?'world':scope.toLowerCase())+'.bin',spec)
  }
  verify('transport/routes.bin',transport.routes)
  const actual=readdirSync(root,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
    .map(f=>resolve(f.parentPath,f.name))
  assert.deepEqual(actual.sort(),[...inventory].map(n=>resolve(root,n)).sort())
})

test('credits link to downloadable source layers and identify the data snapshot',()=>{
  const page=read(manifest.terms).toString()
  assert.doesNotMatch(page,/\{\{/)
  for(const name of ['date','license','credit']){
    assert.equal(manifest[name],catalog[name])
    assert.ok(page.includes(catalog[name]))
  }
  for(const path of [manifest.database,'sources.json','catalog.json','manifest.json',
    'transport/index.json','transport/cn.bin','transport/routes.bin']){
    assert.ok(page.includes('href="'+path+'"'),path)
  }
  assert.ok(page.includes('id="terrain"')&&page.includes('id="transport"'))
})
