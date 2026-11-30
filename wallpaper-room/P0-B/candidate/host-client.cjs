const { EventEmitter } = require('node:events')

// Reuses the existing desktop credential and /say + /events native Session routes.
function createHostClient({ origin, readToken, audit = () => {}, retryMs = 5000 }) {
  const events = new EventEmitter()
  let state = { online: false, sessionId: null }, stopped = false, timer, controller
  const headers = () => ({ 'X-DSH-Pet-Desk': readToken() || '' })
  function update(next) {
    state = { ...state, ...next }
    events.emit('status', { ...state })
    audit('host_status', state)
  }
  async function connect() {
    controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), 5000)
    try {
      const status = await fetch(origin + '/dsh-pet/state', { headers: headers(), signal: controller.signal })
      if (!status.ok) throw Error('host_status_' + status.status)
      const current = await status.json()
      // Never let /say create or select another Session on this entry's behalf.
      if (!current.sessionId) throw Error('primary_session_unavailable')
      const response = await fetch(origin + '/dsh-pet/events', { headers: headers(), signal: controller.signal })
      if (!response.ok) throw Error('host_events_' + response.status)
      clearTimeout(deadline)
      update({ online: true, sessionId: current.sessionId })
      const decoder = new TextDecoder()
      let pending = ''
      for await (const chunk of response.body) {
        pending += decoder.decode(chunk, { stream: true }).replace(/\r/g, '')
        let end
        while ((end = pending.indexOf('\n\n')) !== -1) {
          const frame = pending.slice(0, end); pending = pending.slice(end + 2)
          for (const line of frame.split('\n')) {
            if (!line.startsWith('data: ')) continue
            let message
            try { message = JSON.parse(line.slice(6)) } catch { continue }
            if (message.t === 'hello') {
              if (!message.sessionId) throw Error('primary_session_unavailable')
              update({ sessionId: message.sessionId })
            }
            if (message.sessionId && message.sessionId !== state.sessionId) continue
            if (['user', 'assistant', 'turn-start', 'turn-end'].includes(message.t) && !message.suppressPresentation) {
              events.emit('message', message)
              audit('session_event', { type: message.t, sessionId: state.sessionId, turn: message.turn, messageId: message.messageId })
            }
          }
        }
      }
    } catch (error) {
      if (!stopped) audit('host_disconnected', { reason: error.message })
    } finally {
      clearTimeout(deadline)
      if (!stopped) { update({ online: false }); timer = setTimeout(connect, retryMs) }
    }
  }
  return {
    events,
    getState: () => ({ ...state }),
    start: connect,
    async send(text) {
      if (!state.online || !state.sessionId) throw Error('Host 暂时离线，请恢复后重新发送；不会排队补发。')
      if (typeof text !== 'string' || !text.trim()) throw Error('请输入消息')
      const sessionId = state.sessionId
      audit('user_submit', { sessionId })
      // A single explicit user submission. No automatic retry or offline queue.
      const response = await fetch(origin + '/dsh-pet/say', {
        method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), sessionId }), signal: AbortSignal.timeout(120000),
      })
      const result = await response.json()
      if (!response.ok || !result.ok) throw Error(result.error || '发送失败；请先核对当前回合，不要重复发送。')
      audit('user_accepted', { sessionId: result.sessionId })
      return { ok: true, sessionId: result.sessionId }
    },
    stop() { stopped = true; clearTimeout(timer); controller?.abort(); events.removeAllListeners() },
  }
}
module.exports = { createHostClient }
