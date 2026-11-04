import { validateIdentity, matchIdentity } from '../identity/contract.js'
import { memoryError, validateMemoryStore } from './schema.js'

export const MEMORY_READ_LIMITS = Object.freeze({
  conversation:Object.freeze({records:4,bytes:2048}),
  user_request:Object.freeze({records:8,bytes:4096}),
  memory_management:Object.freeze({records:16,bytes:8192}),
})
const fail = code => { throw memoryError(code) }
const explicitSources = new Set(['user_explicit','conversation_selection','result_selection'])
const uuid = value => typeof value==='string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
const name = value => typeof value==='string' && /^[a-zA-Z0-9:_-]{1,64}$/.test(value)
function fields(value,required,optional=[]){
  if(!value || typeof value!=='object' || Array.isArray(value) || required.some(key=>!Object.hasOwn(value,key)) ||
    Object.keys(value).some(key=>![...required,...optional].includes(key)))fail('memory_query_invalid')
}
function validateQuery(query,purpose){
  fields(query,[],['type','id','key','kind','text','limit'])
  if(query.type!==undefined&&!['fact','experience'].includes(query.type) ||
    query.id!==undefined&&!uuid(query.id) || query.key!==undefined&&!name(query.key) || query.kind!==undefined&&!name(query.kind) ||
    query.limit!==undefined&&(!Number.isSafeInteger(query.limit)||query.limit<1))fail('memory_query_invalid')
  if(query.text!==undefined&&(typeof query.text!=='string'||!query.text.trim()||Buffer.byteLength(query.text)>256||/[\u0000-\u001f]/.test(query.text)))fail('memory_query_invalid')
  if(query.key!==undefined&&query.kind!==undefined || query.type==='experience'&&query.key!==undefined ||
    query.type==='fact'&&query.kind!==undefined)fail('memory_query_invalid')
  if(purpose==='conversation' && (query.type==='experience'||query.kind!==undefined))fail('memory_query_purpose_denied')
  if(purpose!=='memory_management'&&!['id','key','kind','text'].some(key=>query[key]!==undefined))fail('memory_query_selector_required')
}
function matches(record,type,query){
  if(query.type!==undefined&&query.type!==type || query.id!==undefined&&query.id!==record.id ||
    query.key!==undefined&&(type!=='fact'||query.key!==record.key) || query.kind!==undefined&&(type!=='experience'||query.kind!==record.kind))return false
  if(query.text!==undefined){
    const haystack=type==='fact'?record.key+'\n'+record.value:record.kind+'\n'+record.description
    if(!haystack.toLowerCase().includes(query.text.trim().toLowerCase()))return false
  }
  return true
}
function project(record,type,purpose){
  if(purpose==='memory_management')return {type,...record}
  if(type==='fact')return {type,id:record.id,key:record.key,value:record.value,source:record.source,...(purpose==='user_request'?{confirmedAt:record.confirmedAt}:{})}
  return {type,id:record.id,kind:record.kind,description:record.description,source:record.source,occurredAt:record.occurredAt}
}

/** Host-bound read capability; purposes are authorization supplied by trusted assembly.
 * Context identity/purpose are claims to validate, not authentication of a Renderer.
 * Uses the existing Store's read-only snapshot. No load/init/prune/write fallback.
 */
export function createMemoryReadPolicy({store,identity,purposes,now=Date.now}={}){
  const binding=validateIdentity(identity)
  if(!Array.isArray(purposes)||!purposes.length||purposes.length>3||new Set(purposes).size!==purposes.length||
    purposes.some(p=>!Object.hasOwn(MEMORY_READ_LIMITS,p)))fail('memory_read_purpose_invalid')
  const permitted=new Set(purposes)
  if(typeof store?.snapshot!=='function')fail('memory_read_store_invalid')
  let disposed=false
  return Object.freeze({
    queryMemory(context){
      if(disposed)fail('memory_read_unavailable')
      fields(context,['identity','purpose','query'])
      if(!matchIdentity(validateIdentity(context.identity),binding))fail('memory_identity_conflict')
      if(!permitted.has(context.purpose))fail('memory_read_purpose_denied')
      const {purpose,query}=context
      validateQuery(query,purpose)
      // Validate the whole snapshot before filtering, including corrupt expired records.
      const snapshot=validateMemoryStore(store.snapshot(),binding),at=now()
      if(!Number.isSafeInteger(at)||at<snapshot.updatedAt)fail('memory_clock_invalid')
      const limits=MEMORY_READ_LIMITS[purpose],max=Math.min(query.limit??limits.records,limits.records)
      const result={purpose,revision:snapshot.revision,records:[],truncated:false}
      // Preserve stored order; no read counts, reinforcement, ranking or event replay.
      for(const [type,records] of [['fact',snapshot.facts],['experience',snapshot.experiences]]){
        for(const record of records){
          if(record.expiresAt!==null&&at>=record.expiresAt || purpose==='conversation'&&type!=='fact' ||
            purpose!=='memory_management'&&!explicitSources.has(record.source.type) || !matches(record,type,query))continue
          const selected=project(record,type,purpose)
          if(result.records.length>=max || Buffer.byteLength(JSON.stringify({...result,records:[...result.records,selected],truncated:false}))>limits.bytes){
            result.truncated=true;continue
          }
          result.records.push(selected)
        }
      }
      return structuredClone(result)
    },
    dispose(){disposed=true},
  })
}
