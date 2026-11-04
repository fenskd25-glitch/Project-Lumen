import { validateIdentity, matchIdentity } from '../identity/contract.js'

export const MEMORY_LIMITS = Object.freeze({ facts:64, experiences:128, textBytes:1024, fileBytes:512*1024, sourceHistory:8 })
export const memoryError = code => Object.assign(new Error(code), {code})
const fail = code => { throw memoryError(code) }
const exact = (value, fields) => value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).sort().join()===fields.split(',').sort().join()
const timestamp = value => Number.isSafeInteger(value) && value>=0
const uuid = value => typeof value==='string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
const name = value => typeof value==='string' && /^[a-zA-Z0-9:_-]{1,64}$/.test(value)
const text = value => typeof value==='string' && !!value.trim() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) && Buffer.byteLength(value)<=MEMORY_LIMITS.textBytes
const sourceTypes = new Set(['user_explicit','bond_event','routine_event','result_selection','conversation_selection'])
function source(value) {
  return exact(value,'type,id') && sourceTypes.has(value.type) && typeof value.id==='string' && /^[a-zA-Z0-9:_-]{1,128}$/.test(value.id)
}
export function memoryIdentity(value) {
  const id=validateIdentity(value)
  return Object.freeze({characterId:id.characterId,userId:id.userId,instanceId:id.instanceId})
}
export function validateFact(value) {
  const history=value && Object.hasOwn(value,'sourceHistory')
  if(!exact(value,'id,key,value,source,createdAt,updatedAt,confirmedAt,expiresAt'+(history?',sourceHistory':'')) || !uuid(value.id) || !name(value.key) ||
    !text(value.value) || !source(value.source) || ![value.createdAt,value.updatedAt,value.confirmedAt].every(timestamp) ||
    value.createdAt>value.confirmedAt || value.confirmedAt>value.updatedAt ||
    !(value.expiresAt===null || timestamp(value.expiresAt) && value.expiresAt>value.updatedAt)) fail('memory_fact_invalid')
  if(history){
    if(!Array.isArray(value.sourceHistory)||value.sourceHistory.length>MEMORY_LIMITS.sourceHistory)fail('memory_source_history_invalid')
    let previous=value.createdAt
    const seen=new Set([JSON.stringify([value.source.type,value.source.id])])
    for(const entry of value.sourceHistory){
      if(!exact(entry,'source,confirmedAt,replacedAt')||!source(entry.source)||!timestamp(entry.confirmedAt)||!timestamp(entry.replacedAt)||
        entry.confirmedAt<previous||entry.replacedAt<entry.confirmedAt||entry.replacedAt>value.confirmedAt)fail('memory_source_history_invalid')
      const key=JSON.stringify([entry.source.type,entry.source.id]);if(seen.has(key))fail('memory_source_history_invalid')
      seen.add(key);previous=entry.replacedAt
    }
  }
  return structuredClone(value)
}
export function validateExperience(value) {
  if(!exact(value,'id,kind,description,source,occurredAt,recordedAt,expiresAt') || !uuid(value.id) || !name(value.kind) ||
    !text(value.description) || !source(value.source) || ![value.occurredAt,value.recordedAt].every(timestamp) ||
    value.occurredAt>value.recordedAt || !(value.expiresAt===null || timestamp(value.expiresAt) && value.expiresAt>value.recordedAt)) fail('memory_experience_invalid')
  return structuredClone(value)
}
export function validateMemoryStore(value, expectedIdentity) {
  // Expected identity is provided by trusted assembly, never inferred from the file.
  validateIdentity(expectedIdentity)
  if(!exact(value,'version,identity,revision,createdAt,updatedAt,facts,experiences') || value.version!==1 ||
    !exact(value.identity,'characterId,userId,instanceId')) fail('memory_store_invalid')
  if(!matchIdentity({version:1,...value.identity},expectedIdentity)) fail('memory_identity_conflict')
  if(!timestamp(value.revision) || !timestamp(value.createdAt) || !timestamp(value.updatedAt) || value.updatedAt<value.createdAt ||
    !Array.isArray(value.facts) || !Array.isArray(value.experiences)) fail('memory_store_invalid')
  if(value.facts.length>MEMORY_LIMITS.facts || value.experiences.length>MEMORY_LIMITS.experiences ||
    Buffer.byteLength(JSON.stringify(value))>MEMORY_LIMITS.fileBytes) fail('memory_capacity')
  const ids=new Set(), keys=new Set(), sources=new Set()
  for(const raw of value.facts){
    const r=validateFact(raw)
    if(ids.has(r.id)||keys.has(r.key))fail('memory_duplicate')
    if(r.createdAt<value.createdAt || r.updatedAt>value.updatedAt)fail('memory_time_invalid')
    ids.add(r.id);keys.add(r.key)
  }
  for(const raw of value.experiences){
    const r=validateExperience(raw),key=JSON.stringify([r.source.type,r.source.id])
    if(ids.has(r.id)||sources.has(key))fail('memory_duplicate')
    if(r.recordedAt<value.createdAt || r.recordedAt>value.updatedAt)fail('memory_time_invalid')
    ids.add(r.id);sources.add(key)
  }
  return structuredClone(value)
}
