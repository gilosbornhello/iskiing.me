/** Offline guardrails for the proposed API, independent of any running server. */
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { interests, levels } from '../src/buddy/trip.ts'
import { locales } from '../src/i18n/core.ts'
import { reasons } from '../src/buddy/model.ts'

const spec=JSON.parse(readFileSync(new URL('../docs/buddy/openapi.json',import.meta.url),'utf8'))
const schemas=spec.components.schemas
const ops=Object.entries(spec.paths).flatMap(([path,methods])=>
  Object.entries(methods).map(([method,action])=>({path,method,...action})))
const get=id=>ops.find(op=>op.operationId===id)
function resolve({$ref}){
  assert($ref.startsWith('#/components/'))
  const target=$ref.slice(2).split('/').reduce((parent,key)=>parent?.[key],spec)
  assert(target,$ref)
  return target
}
const fields=schema=>Object.keys(schema.properties)
function referencedFields(schema){
  if(schema.$ref)return referencedFields(resolve(schema))
  if(schema.oneOf)return schema.oneOf.flatMap(referencedFields)
  if(schema.type==='array')return referencedFields(schema.items)
  if(!schema.properties)return []
  return [...fields(schema),...Object.values(schema.properties).flatMap(referencedFields)]
}
function responseFields(op){
  const shape=op.responses['200']?.content['application/json'].schema
  return shape?referencedFields(shape):[]
}

test('Buddy contract is self-contained with only reserved example destinations',()=>{
  assert.equal(spec.openapi,'3.1.0')
  assert.equal(new Set(ops.map(op=>op.operationId)).size,ops.length)
  assert(ops.length>20)
  const walk=value=>{
    if(!value||typeof value!=='object')return
    if(value.$ref)resolve(value)
    if(value.type==='object'){
      assert.equal(value.additionalProperties,false)
      for(const key of value.required)assert(key in value.properties)
    }
    for(const [name,child] of Object.entries(value)){
      if(/url$/i.test(name))assert(new URL(child).hostname.endsWith('.example'))
      walk(child)
    }
  }
  walk(spec)
  for(const op of ops){
    const names=(op.parameters||[]).map(resolve).filter(p=>p.in==='path').map(p=>p.name)
    assert.deepEqual(names,[...op.path.matchAll(/\{(\w+)\}/g)].map(m=>m[1]))
    for(const r of Object.values(op.responses)){
      const response=r.$ref?resolve(r):r
      assert.equal(resolve(response.headers['Cache-Control']).schema.const,'no-store')
    }
  }
})

test('Only shortlist and draft accept agent credentials. Writes require an idempotency key.',()=>{
  const delegated=ops.filter(op=>op.security.some(p=>'agent' in p))
  assert.deepEqual(delegated.map(op=>op.operationId).sort(),['agentDraft','agentShortlist'])
  assert.deepEqual(get('agentDraft').security,[{agent:['draft']}])
  assert.deepEqual(get('agentShortlist').security,[{agent:['shortlist']}])
  assert.equal(schemas.AgentList.properties.items.maxItems,3)
  assert.deepEqual(fields(schemas.AgentCandidate).sort(),['candidateRef','levelGap','shared'])
  assert.deepEqual(fields(schemas.DraftInput).sort(),['activity','candidateRef'])
  assert.deepEqual(fields(schemas.Draft).sort(),['activity','candidateRef','draftId','language'])
  for(const op of ops){
    if(!delegated.includes(op)){
      assert.deepEqual(op.security,[op.method==='get'?{personSession:[]}:{personSession:[],csrf:[]}])
    }
    if(op.method!=='get'){
      const key=op.parameters.map(resolve).find(p=>p.name==='Idempotency-Key')
      assert(key.required&&key.in==='header',op.operationId)
    }
  }
})

test('Private reads have independent routes. Users cannot self-declare payment or override the price.',()=>{
  for(const [field,owner] of [['peerContact','readContact'],['experience','readDetails'],['pace','readDetails'],['habits','readDetails']]){
    assert.deepEqual(ops.filter(op=>responseFields(op).includes(field)).map(op=>op.operationId),[owner])
  }
  for(const key of ['InviteInput','GrantInput','OrderInput','ProfileInput','ExchangeInput']){
    assert(schemas[key].required.includes('accept')&&schemas[key].properties.accept.const===true)
  }
  assert.deepEqual(fields(schemas.OrderInput).sort(),['accept','consentVersion','provider','quoteId','shareId'])
  assert.deepEqual(fields(schemas.ExchangeReply.oneOf[1]),['answer'])
  assert.equal(schemas.ExchangeReply.oneOf[0].properties.accept.const,true)
  assert.deepEqual(fields(schemas.ExchangeInput).sort(),['accept','channel','consentVersion','contactRef'])
})

test('Fixture labels, channels and moderation reasons match the API vocabulary',()=>{
  assert.deepEqual(schemas.Interest.enum,interests)
  assert.deepEqual(schemas.Level.enum,levels)
  assert.deepEqual(schemas.Language.enum,locales)
  assert.deepEqual(schemas.Exchange.properties.channel.enum,['wechat','whatsapp'])
  assert.deepEqual(schemas.SafetyInput.oneOf[1].properties.reason.enum,reasons)
})
