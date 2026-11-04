// Sampled by the existing desktop poll; no timer or model call of its own.
// 60 seconds is the current G06 idle boundary, not a new user routine.
function createUserActivity({ readIdleSeconds, readAppScene = () => 'unknown', publish, now = Date.now }) {
  let previous = null
  return {
    sample(force = false) {
      const idleSeconds = readIdleSeconds()
      const appScene = readAppScene()
      const sceneChanged = appScene !== previous?.appScene
      if (!force && idleSeconds === previous?.idleSeconds && !sceneChanged) return
      const state = idleSeconds >= 60 ? 'idle' : 'active'
      const transition = previous && previous.state !== state ? state : null
      const snapshot = force || !previous
      const event = { appScene, sceneChanged, snapshot, source: 'windows', state, idleSeconds, transition, at: now() }
      previous = event
      publish(event)
      return event
    },
  }
}
module.exports = { createUserActivity }
