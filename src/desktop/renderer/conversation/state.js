/** Volatile output state. No text, persistence, identity or request data. */
export function createConversationState({ voice, notify = () => {} } = {}) {
  let active = null, generation = 0
  let snapshot = { state: 'idle', voiceActive: false, turnId: null }
  const listeners = new Set()
  const owns = token => active === token
  function publish(state, voiceActive = false) {
    snapshot = { state, voiceActive, turnId: active?.id ?? null }
    try { notify({ ...snapshot }) } catch {}
    for (const listener of listeners) { try { listener({ ...snapshot }) } catch {} }
  }
  function finish(token) {
    if (!owns(token)) return false
    active = null; publish('idle'); return true
  }
  function interrupt(token = active) {
    if (token && !owns(token)) return false
    active = null // Invalidate before cancellation emits synchronous voice events.
    publish('interrupted')
    try { voice?.cancel() } catch {}
    publish('idle'); return true
  }
  const unsubscribe = voice?.subscribe(event => {
    if (!active || event.id !== active.id) return
    if (event.type === 'voice:playing') publish('responding', true)
    else if (['voice:ended', 'voice:error', 'voice:cancelled'].includes(event.type)) finish(active)
  })
  return Object.freeze({
    begin(id, { proactive = false } = {}) {
      if (active || voice?.getState().active) interrupt()
      const token = Object.freeze({ id, generation: ++generation })
      active = token; publish(proactive ? 'thinking' : 'listening'); return token
    },
    thinking(token) { if (owns(token)) publish('thinking') },
    responding(token, id = token?.id) {
      if (!owns(token)) return token
      if (id !== token.id) active = Object.freeze({id,generation:++generation})
      publish('responding'); return active
    },
    complete(token, voiceResult) {
      // A duplicate Presentation can return an old accepted result without replaying Voice.
      if (owns(token) && (!voiceResult?.accepted ||
          !snapshot.voiceActive && voice?.getState().active?.id !== token.id)) finish(token)
    },
    finish, interrupt,
    reset() { interrupt() },
    getState: () => ({ ...snapshot }),
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    dispose() { interrupt(); unsubscribe?.(); listeners.clear() },
  })
}
