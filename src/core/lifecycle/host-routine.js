import { randomUUID } from 'node:crypto'

const fail = code => { throw Error(code) }
const states = new Set(['awake','sleeping'])
const minute = value => {
  if(typeof value!=='string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))fail('routine_schedule_invalid')
  const [h,m]=value.split(':').map(Number);return h*60+m
}
export function validateRoutineConfig(config={enabled:false}) {
  if(!config || typeof config.enabled!=='boolean')fail('routine_schedule_invalid')
  if(!config.enabled)return Object.freeze({enabled:false})
  const wake=minute(config.wakeAt),sleep=minute(config.sleepAt)
  if(wake===sleep)fail('routine_schedule_invalid')
  return Object.freeze({enabled:true,wake,sleep})
}
export function desiredRoutineState(config,now) {
  const d=new Date(now),m=d.getHours()*60+d.getMinutes()
  const awake=config.wake<config.sleep ? m>=config.wake && m<config.sleep : m>=config.wake || m<config.sleep
  return awake?'awake':'sleeping'
}
export function validateRoutineRecord(s,characterId) {
  if(!s || Object.keys(s).sort().join()!=='characterId,events,sequence,state,updatedAt,version' || s.version!==1 || s.characterId!==characterId || !states.has(s.state) ||
    !Number.isSafeInteger(s.updatedAt) || s.updatedAt<0 || !Number.isSafeInteger(s.sequence) || s.sequence<1 ||
    !Array.isArray(s.events) || !s.events.length || s.events.length>128 || s.sequence<s.events.length)fail('routine_archive_invalid')
  const ids=new Set();let previous=s.sequence-s.events.length,prior=null
  for(const e of s.events){
    if(!e || Object.keys(e).sort().join()!=='at,characterId,from,id,sequence,to,type' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(e.id) || ids.has(e.id) ||
      e.characterId!==characterId || !['routine_initialized','routine_transition','routine_reconciled'].includes(e.type) ||
      !Number.isSafeInteger(e.sequence) || e.sequence!==previous+1 || !Number.isSafeInteger(e.at) || e.at<0 ||
      !states.has(e.to) || !(e.type==='routine_initialized' ? e.from===null && e.sequence===1 : states.has(e.from) && e.from!==e.to) ||
      prior && (e.from!==prior.to || e.at<prior.at))fail('routine_archive_invalid')
    ids.add(e.id);previous=e.sequence;prior=e
  }
  const last=s.events.at(-1)
  if(last.sequence!==s.sequence || last.at!==s.updatedAt || last.to!==s.state)fail('routine_archive_invalid')
  return structuredClone(s)
}
/** State only: no motion, dialogue, LLM, tools or independent scheduler. */
export function createHostRoutine({config,store,characterId='lumen-next',now=Date.now,eventId=randomUUID}={}) {
  const schedule=validateRoutineConfig(config)
  if(typeof characterId!=='string' || !/^[a-z0-9_-]{1,64}$/.test(characterId))fail('routine_identity_invalid')
  let state=null,fault=false,disposed=false
  const timestamp=()=>{const t=now();if(!Number.isSafeInteger(t)||t<0)fail('routine_clock_invalid');return t}
  function commit(target,type,at) {
    const next={version:1,characterId,state:target,updatedAt:at,sequence:(state?.sequence||0)+1,events:[...(state?.events||[])]}
    next.events.push({id:eventId(),type,at,from:state?.state||null,to:target,characterId,sequence:next.sequence})
    next.events=next.events.slice(-128)
    validateRoutineRecord(next,characterId)
    store.save(next) // Commit state + event together before exposing either.
    state=next
    return snapshot()
  }
  function snapshot(){return {enabled:schedule.enabled,available:!fault && !disposed,characterId,state:state?.state||null,updatedAt:state?.updatedAt||null,lastEvent:state?structuredClone(state.events.at(-1)):null}}
  if(schedule.enabled){
    if(typeof store?.load!=='function'||typeof store.save!=='function')fail('routine_store_required')
    const saved=store.load();if(saved!==null)state=validateRoutineRecord(saved,characterId)
    const at=timestamp(),target=desiredRoutineState(schedule,at)
    if(!state)commit(target,'routine_initialized',at)
    else if(at<state.updatedAt)fail('routine_clock_reversed')
    else if(state.state!==target)commit(target,'routine_reconciled',at)
  }
  return Object.freeze({snapshot,dispose(){disposed=true},tick(){
    if(!schedule.enabled||fault||disposed)return null
    try{
      const at=timestamp();if(at<state.updatedAt)fail('routine_clock_reversed')
      const target=desiredRoutineState(schedule,at)
      return target===state.state?null:commit(target,'routine_transition',at)
    }catch{fault=true;throw Error('routine_state_unavailable')}
  }})
}
