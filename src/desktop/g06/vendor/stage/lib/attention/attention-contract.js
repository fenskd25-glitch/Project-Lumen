export const OBSERVATIONS = Object.freeze({
  user_returned: 'windows_user_activity', long_work: 'user_activity', project_updated: 'project_event', routine_due: 'routine_event',
  task_completed: 'dsh_task_terminal', task_failed: 'dsh_task_terminal',
})
export const isTaskFeedback = value => ['task_completed','task_failed'].includes(value?.type ?? value?.reason)
function validMetadata(event) {
  const meta=event.metadata
  if(event.type==='user_returned')return Object.keys(meta).sort().join()==='eventId,sessionHash'&&[meta.eventId,meta.sessionHash].every(x=>/^[a-f0-9]{64}$/.test(x))
  if(isTaskFeedback(event))return /^[a-f0-9]{64}$/.test(meta.taskId??'') && /^[a-f0-9]{64}$/.test(meta.sessionHash??'') &&
    Object.keys(meta).every(k=>k==='taskId'||k==='sessionHash'||event.type==='task_failed'&&k==='errorCode') &&
    (meta.errorCode===undefined||typeof meta.errorCode==='string'&&/^[A-Z][A-Z0-9_-]{0,63}$/.test(meta.errorCode))
  return Object.keys(meta).every(k=>k==='durationSeconds') &&
    (meta.durationSeconds===undefined||Number.isFinite(meta.durationSeconds)&&meta.durationSeconds>=0&&meta.durationSeconds<=86400)
}
export const ATTENTION_COOLDOWN_MS = 10 * 60000
export function validAttentionEvent(event) {
  return !!event && typeof event === 'object' && !Array.isArray(event) &&
    Object.keys(event).sort().join() === 'confidence,id,importance,metadata,source,timestamp,type' &&
    typeof event.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(event.id) &&
    Object.hasOwn(OBSERVATIONS,event.type) && event.source === OBSERVATIONS[event.type] &&
    [event.importance,event.confidence].every(v=>Number.isFinite(v)&&v>=0&&v<=1) &&
    Number.isSafeInteger(event.timestamp) && event.timestamp >= 0 &&
    !!event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata) &&
    validMetadata(event)
}
export function validAttentionDecision(value) {
  return !!value && Object.keys(value).sort().join() === 'cooldown,reason,score,shouldInterrupt' &&
    Number.isFinite(value.score) && value.score>=0 && value.score<=1 &&
    typeof value.shouldInterrupt === 'boolean' && typeof value.reason === 'string' &&
    Number.isSafeInteger(value.cooldown) && value.cooldown>=ATTENTION_COOLDOWN_MS
}
