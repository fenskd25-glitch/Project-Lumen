// Latest native turn only. Pending text is transient presentation, not a new
// task queue or history store. Missing TTL is NOT converted to invented expiry.
export function createPresentationGate({ now = Date.now } = {}) {
  let sessionId = null, turn = 0, finished = 0, suspended = false, powerSequence = 0
  let reply = null, end = null, expiredReply = false
  const expired = message => Number.isFinite(message.expiresAt) && now() >= message.expiresAt
  const clear = () => { reply = end = null; expiredReply = false }
  function receive(message, deliver) {
    if (message.t === 'hello' && message.sessionId !== sessionId) {
      sessionId = message.sessionId; turn = finished = 0; clear()
    }
    if (message.sessionId && sessionId && message.sessionId !== sessionId) return false
    if (message.t === 'user') clear()
    if (Number.isSafeInteger(message.turn)) {
      if (message.turn < turn || (message.turn <= finished && ['turn-start','assistant','delta','turn-end'].includes(message.t))) return false
      if (message.turn > turn) { turn = message.turn; clear() }
    }
    if (message.t === 'assistant' && expired(message)) { expiredReply = true; reply = null; return false }
    if (message.t === 'turn-end') {
      finished = Math.max(finished, message.turn ?? turn)
      if ((message.reason?.kind ?? message.reason) !== 'completed') reply = null
      if (expiredReply || expired(message)) message = { ...message, suppressPresentation: true }
    }
    if (suspended) {
      if (message.t === 'assistant') reply = message
      if (message.t === 'turn-end') end = message
      return false
    }
    deliver(message)
    return true
  }
  function power(event, deliver) {
    if (!Number.isSafeInteger(event?.sequence) || event.sequence <= powerSequence || !['suspend','resume'].includes(event.type)) return false
    powerSequence = event.sequence
    suspended = event.type === 'suspend'
    if (!suspended) {
      const savedReply = reply, savedEnd = end
      clear()
      if (savedReply && !expired(savedReply)) deliver(savedReply)
      if (savedEnd) deliver(savedReply && expired(savedReply) ? { ...savedEnd, suppressPresentation: true } : savedEnd)
    }
    return true
  }
  return {
    receive, power,
    token: () => ({ sessionId, turn, powerSequence }),
    isCurrent: token => !suspended && token.sessionId === sessionId && token.turn === turn && token.powerSequence === powerSequence,
    get suspended() { return suspended },
  }
}
export const presentation = createPresentationGate()
