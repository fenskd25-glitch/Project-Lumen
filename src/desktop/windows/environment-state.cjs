// Local observations only. No screenshots, Host requests or conversation events.
const STATE_FIELDS = ['system_state', 'display_state', 'session_locked', 'user_activity', 'foreground_app_category']
function createEnvironmentState({ publish = () => {}, now = Date.now } = {}) {
  let state = { system_state: 'awake', display_state: 'unknown', session_locked: 'unknown',
    user_activity: 'unknown', idle_seconds: null, foreground_app_category: 'unknown',
    last_activity_at: null, last_activity_at_is_approximate: true, observed_at: now(),
    last_state_change_at: null, changed_at: {} }
  const snapshot = () => ({ ...state, changed_at: { ...state.changed_at } })
  function update(patch, at) {
    const changed = STATE_FIELDS.filter(key => Object.hasOwn(patch, key) && patch[key] !== state[key])
    state = { ...state, ...patch, observed_at: at }
    if (!changed.length) return
    state.last_state_change_at = at
    for (const key of changed) state.changed_at[key] = at
    publish({ type: 'environment_changed', at, changed_fields: changed, snapshot: snapshot() })
  }
  return {
    snapshot,
    power(event) {
      const patch = { suspend: { system_state: 'sleeping' }, resume: { system_state: 'awake' },
        'lock-screen': { session_locked: true }, 'unlock-screen': { session_locked: false } }[event.type]
      if (patch) update(patch, event.at)
    },
    display(event) { update({ display_state: event.display }, event.at) },
    activity(event) {
      update({ user_activity: event.state, idle_seconds: event.idleSeconds,
        foreground_app_category: event.appScene,
        last_activity_at: event.at - event.idleSeconds * 1000 }, event.at)
    },
  }
}
module.exports = { createEnvironmentState }
