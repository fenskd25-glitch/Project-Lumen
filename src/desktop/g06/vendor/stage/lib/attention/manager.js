import { createAttentionState } from './state.js'
import { interruptionDecision, screenPriority, PRIORITIES } from './policy.js'
import { evaluateAttention } from './attention-engine.js'

/** No timer, persistence, screenshots or unbounded history. Reevaluated by existing heartbeat. */
export function createAttentionManager({ now = Date.now, isAiBusy = () => false, dwellMs, screenEnabled = () => true } = {}) {
  const state = createAttentionState({ now, dwellMs })
  let pending = [], lastDecision = null, disposed = false
  function snapshot() {
    const s = state.getState()
    s.evidence.aiBusy ||= isAiBusy()
    return s
  }
  function prune() { pending = pending.filter(e => now() < e.expiresAt && screenEnabled()); if (!screenEnabled()) state.clearScreen() }
  const decide = event => {
    lastDecision = disposed ? { version: 1, decision: 'suppress', attention: 'unknown', reason: 'disposed', priority: event.priority, retryAfterMs: null, expiresAt: event.expiresAt ?? null } : interruptionDecision(event, snapshot(), now())
    return { ...lastDecision }
  }
  function screenEvent(event) {
    const priority = screenPriority(event.eventType), createdAt = event.createdAt ?? now()
    return { source: 'screen', type: event.eventType, priority, salience: event.salience, createdAt,
      expiresAt: createdAt + (priority === 'high' ? 600000 : 180000), requiresReply: false,
      dedupeKey: event.scene + ':' + event.eventType,
      // Transient, minimal event context only; no image/evidence/title retained.
      payload: { version: 1, scene: event.scene, eventType: event.eventType, summary: event.summary,
        confidence: event.confidence, salience: event.salience, sensitive: false, evidence: [], createdAt } }
  }
  function considerScreen(value) {
    prune()
    const event = screenEvent(value), decision = decide(event)
    if (decision.decision === 'defer') {
      // A duplicate cannot extend the original TTL.
      if (!pending.some(e => e.dedupeKey === event.dedupeKey)) {
        if (pending.length < 3) pending.push(event)
        else {
          const weakest = pending.reduce((a, b) => PRIORITIES.indexOf(a.priority) <= PRIORITIES.indexOf(b.priority) ? a : b)
          if (PRIORITIES.indexOf(event.priority) > PRIORITIES.indexOf(weakest.priority)) pending.splice(pending.indexOf(weakest), 1, event)
        }
      }
    } else pending = pending.filter(e => e.dedupeKey !== event.dedupeKey)
    return decision
  }
  return {
    evaluateObservation: event => evaluateAttention(event, snapshot(), now()),
    considerScreen, decide,
    idle: intent => decide({ source: 'proactive', type: 'idle', priority: 'low', requiresReply: true, intent }),
    takeReady() {
      prune(); pending.sort((a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) || a.createdAt - b.createdAt)
      for (const event of [...pending]) {
        const d = decide(event)
        if (d.decision !== 'defer') pending.splice(pending.indexOf(event), 1)
        if (d.decision === 'allow') return { ...event.payload, attention: d.attention }
      }
      return null
    },
    screenEvidence: value => { if (!disposed) state.screenEvidence(value) },
    clearScreen: () => { state.clearScreen(); pending = [] },
    runtimeEvidence: value => { if (!disposed) state.runtimeEvidence(value) },
    noteUserActivity: () => { pending = []; state.userInteraction() },
    getState() { prune(); return { ...snapshot(), interruption: { lastDecision: lastDecision?.decision ?? null,
      lastReason: lastDecision?.reason ?? null, deferredCount: pending.length, nextDeferredExpiry: pending.length ? Math.min(...pending.map(e => e.expiresAt)) : null }, activeTimers: 0 } },
    dispose() { disposed = true; pending = []; state.reset() },
  }
}
