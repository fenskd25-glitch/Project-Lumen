import { ATTENTION_STATES } from './policy.js'

/** Stores flags/times only. Screen evidence is a lease, never an authoritative state. */
export function createAttentionState({ now = Date.now, dwellMs = 5000, evidenceTtlMs = 20000 } = {}) {
  let state = 'unknown', previous = null, since = now(), lastTransition = null
  let screen = null, runtime = null, busyUntil = 0, lastInteraction = null, candidate = null, candidateAt = 0
  let transitions = [], switches = [], returnCount = 0, lastReturnAt = null
  function update() {
    const t = now(), s = screen && t - screen.at < evidenceTtlMs ? screen : null
    const r = runtime && t - runtime.at < evidenceTtlMs ? runtime : null
    const idle = r?.idleSeconds
    const away = s?.away === true || Number.isFinite(idle) && idle >= 300
    const evidence = { away, fullscreen: s?.fullscreen === true, taskStable: (s?.taskStableForMs ?? 0) >= 30000,
      interactionBurst: t < busyUntil, aiBusy: r?.aiBusy === true, voiceBusy: r?.voiceBusy === true }
    let target = 'unknown'
    if (away) target = 'away'
    else if (evidence.interactionBurst) target = 'busy'
    else if (s?.attention === 'immersed') target = 'immersed'
    else if (s?.attention === 'focused' && evidence.taskStable) target = 'focused'
    else if (Number.isFinite(idle)) target = idle >= 60 ? 'idle' : 'available'
    else if (['available', 'idle'].includes(s?.attention)) target = s.attention
    else if (lastInteraction !== null && t - lastInteraction < 60000) target = 'available'
    if (target !== candidate) { candidate = target; candidateAt = t }
    // Away, interaction bursts and return are immediate; sustained focus has dwell on entry/exit.
    const immediate = target === 'away' || target === 'busy' || state === 'away' || state === 'busy' || target === 'unknown'
    if (target !== state && (immediate || t - candidateAt >= dwellMs)) {
      previous = state; state = target; since = t; lastTransition = t
      if (previous === 'away' && ['available', 'idle'].includes(state)) { returnCount++; lastReturnAt = t }
      transitions.push({ from: previous, to: state, at: t }); transitions = transitions.slice(-8)
    }
    const deadlines = [s ? s.at + evidenceTtlMs : null, r ? r.at + evidenceTtlMs : null,
      lastInteraction !== null ? lastInteraction + 60000 : null, busyUntil].filter(v => Number.isFinite(v) && v > t)
    return { appScene:r?.appScene??'unknown',attentionState: state, interactionBusyUntil: busyUntil, evaluatedAt: t, evidenceExpiresAt: deadlines.length ? Math.min(...deadlines) : t,
      attentionSince: since, previousAttentionState: previous, lastTransitionAt: lastTransition,
      evidence, returnTransition: { type: 'user_returned', count: returnCount, lastAt: lastReturnAt }, transitions: transitions.map(v => ({ ...v })) }
  }
  return {
    screenEvidence(value) {
      const attention = ATTENTION_STATES.includes(value?.attention) ? value.attention : 'unknown'
      screen = { at: now(), attention, away: value?.away === true, fullscreen: value?.fullscreen === true,
        taskStableForMs: Number.isFinite(value?.taskStableForMs) ? Math.max(0, value.taskStableForMs) : 0 }
      if (value?.changed === true) { switches = switches.filter(t => now() - t < 10000); switches.push(now()); switches = switches.slice(-4); if (switches.length >= 3) busyUntil = now() + 8000 }
      return update()
    },
    clearScreen() { screen = null; switches = []; return update() },
    runtimeEvidence(value) { runtime = { at: now(), appScene:['coding','document','browser','other','unknown'].includes(value?.appScene)?value.appScene:'unknown', idleSeconds: Number.isFinite(value?.idleSeconds) ? value.idleSeconds : null,
      aiBusy: value?.aiBusy === true, voiceBusy: value?.voiceBusy === true }; return update() },
    userInteraction() { lastInteraction = now(); busyUntil = now() + 8000; return update() },
    getState: update,
    reset() { screen = runtime = null; switches = []; transitions = []; busyUntil = 0; lastInteraction = null; candidate = null; state = 'unknown'; previous = null; since = now(); lastTransition = null; returnCount = 0; lastReturnAt = null },
  }
}
