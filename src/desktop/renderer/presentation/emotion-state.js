/** Ephemeral metadata. Director/rig own expiry and priority; no storage/timers. */
export function createEmotionExpressionState({ now = () => performance.now(), currentId = () => null } = {}) {
  let current = null
  const neutral = () => ({ emotion: 'neutral', intensity: 0, durationMs: 0, startedAt: null, expiresAt: null, performanceId: null })
  return Object.freeze({
    accepted({ emotion, intensity, duration, performanceId }) {
      current = { emotion, intensity, durationMs: duration, startedAt: now(), expiresAt: now() + duration, performanceId }
    },
    release(id) { if (current?.performanceId === id) current = null },
    getState() {
      if (current && (now() >= current.expiresAt || currentId() !== current.performanceId)) current = null
      return current ? { ...current } : neutral()
    },
  })
}

/** Intensity affects hold time, never raw Live2D parameters or model-selected motion. */
export function replyEmotionDuration(emotion, intensity) {
  return emotion === 'neutral' ? 800 : Math.round(2000 + 3000 * intensity)
}
