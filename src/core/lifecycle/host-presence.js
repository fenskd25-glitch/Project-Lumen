// Host time settlement only. No model, transport, user activity or reward rules.
export function createHostPresence({ bond, readState, notify, intervalMs = 60000,
  setTimer = setTimeout, clearTimer = clearTimeout, onTime = () => {} } = {}) {
  if (typeof bond?.snapshot !== 'function' || typeof readState !== 'function' ||
      typeof notify !== 'function' || typeof onTime !== 'function' || !Number.isSafeInteger(intervalMs) || intervalMs < 60000)
    throw Error('host_presence_options_invalid')
  let running = false, disposed = false, timer = null, inFlight = null, stopJob = null
  let settlements = 0, notifications = 0, failures = 0
  const fingerprint = value => JSON.stringify(value)
  function schedule() {
    if (!running || disposed || timer !== null || inFlight !== null) return
    timer = setTimer(() => {
      timer = null
      if (!running || disposed) return
      inFlight = Promise.resolve().then(async () => {
        if (!running || disposed) return
        // Serialize before snapshot: the real Bond engine mutates its state.
        const before = fingerprint(readState())
        const snapshot = await bond.snapshot()
        settlements++
        const after = fingerprint(readState())
        if (running && !disposed && before !== after) {
          await notify(snapshot)
          notifications++
        }
        // Routine failure never prevents this cycle's existing Bond settlement.
        if (running && !disposed) await onTime()
      }).catch(() => { failures++ }).finally(() => {
        inFlight = null
        schedule() // Fixed delay, no catch-up ticks or accelerated error retries.
      })
    }, intervalMs)
    timer?.unref?.()
  }
  function stop() {
    running = false
    if (timer !== null) clearTimer(timer)
    timer = null
    if (stopJob) return stopJob
    stopJob = Promise.resolve(inFlight).then(() => { stopJob = null })
    return stopJob
  }
  return Object.freeze({
    start() { if (!disposed && !running && !stopJob) { running = true; schedule() } },
    stop,
    dispose() { disposed = true; return stop() },
    inspect: () => ({ running, disposed, timers:timer === null ? 0 : 1,
      inFlight:inFlight !== null, settlements, notifications, failures }),
  })
}
