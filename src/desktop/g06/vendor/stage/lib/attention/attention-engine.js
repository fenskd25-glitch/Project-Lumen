import {validAttentionEvent,ATTENTION_COOLDOWN_MS} from './attention-contract.js'

/** Rule-only evaluation. Confidence gates reliability; it does not change the score formula. */
export function evaluateAttention(event, context = {}, now = Date.now()) {
  const decision=(score,shouldInterrupt,reason)=>({score,shouldInterrupt,reason,cooldown:ATTENTION_COOLDOWN_MS})
  if (!validAttentionEvent(event)) return decision(0,false,'invalid_event')
  const age=now-event.timestamp
  if (age<0 || age>=5*60000) return decision(0,false,'event_expired')
  const availability=context.evidence?.aiBusy || context.evidence?.voiceBusy ? 0 :
    ({available:1,idle:1,focused:.25,immersed:0,busy:0,away:0,unknown:0}[context.attentionState] ?? 0)
  const timeFactor=1-age/(5*60000)
  const score=Number((event.importance*availability*timeFactor).toFixed(6))
  if (event.confidence<.5) return decision(score,false,'low_confidence')
  return decision(score,score>=.6,score>=.6?event.type:'below_threshold')
}
