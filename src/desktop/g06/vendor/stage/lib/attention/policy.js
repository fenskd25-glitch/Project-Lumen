export const ATTENTION_STATES = Object.freeze(['away', 'idle', 'available', 'focused', 'busy', 'immersed', 'unknown'])
export const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'critical'])

// Priority expresses urgency, not interestingness/salience. Critical is reserved.
export function screenPriority(type) {
  return ['rank_up', 'boss_defeat', 'repeated_failure'].includes(type) ? 'high' : type === 'long_stay' ? 'low' : 'normal'
}
export function interruptionDecision(event, state, now = Date.now()) {
  const attention = ATTENTION_STATES.includes(state.attentionState) ? state.attentionState : 'unknown'
  const priority = PRIORITIES.includes(event.priority) ? event.priority : 'normal'
  const result = (decision, reason) => ({ version: 1, decision, attention, reason, priority,
    retryAfterMs: decision === 'defer' ? 10000 : null, expiresAt: event.expiresAt ?? null })
  if (event.userInitiated === true) return result('allow', 'user_initiated')
  if (event.expiresAt !== undefined && now >= event.expiresAt) return result('suppress', 'event_expired')
  if (priority === 'critical') return result('suppress', 'critical_not_implemented')
  const low = priority === 'low'
  if (state.evidence?.aiBusy || state.evidence?.voiceBusy)
    return result(low ? 'suppress' : 'defer', state.evidence.aiBusy ? 'ai_busy' : 'voice_busy')
  if(state.appScene==='coding'&&event.source==='proactive'&&event.type==='idle'&&(!event.intent||event.intent==='care'))return result('suppress','coding_scene')
  if (['available', 'idle'].includes(attention)) return result('allow', 'available')
  if (attention === 'focused' && priority === 'high') return result('allow', 'focused_high_priority')
  if (low) return result('suppress', 'attention_' + attention)
  return result('defer', 'attention_' + attention)
}
