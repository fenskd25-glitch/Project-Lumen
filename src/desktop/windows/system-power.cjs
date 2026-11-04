// Reuses Next's one-way native power observer. Host delivery is authenticated
// in Main; Renderer cannot manufacture OS observations through this bridge.
const { randomUUID } = require('node:crypto')
const registrations = new WeakMap()
function registerSystemPower({ powerMonitor, getWindow, origin, readToken, beforeSuspend = () => {}, fetchImpl = fetch, now = Date.now }) {
  if (registrations.has(powerMonitor)) return registrations.get(powerMonitor)
  const observerId = randomUUID()
  let disposed = false, suspended = false, sequence = 0, delivery = Promise.resolve()
  function emit(type) {
    if (disposed || (type === 'suspend' && suspended) || (type === 'resume' && !suspended)) return
    suspended = type === 'suspend'
    const event = { type, sequence: ++sequence, at: now(), observerId }
    if (suspended) beforeSuspend()
    try {
      const win = getWindow()
      if (win && !win.isDestroyed() && !win.webContents.isDestroyed() && new URL(win.webContents.getURL()).origin === origin) {
        win.webContents.send('dshpet-system-power', event)
      }
    } catch { /* Window teardown is not an OS command. */ }
    delivery = delivery.then(async () => {
      const token = readToken()
      if (!token) throw Error('DESKTOP_AUTH_UNAVAILABLE')
      const response = await fetchImpl(origin + '/dsh-pet/lifecycle', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-DSH-PET-DESK': token },
        body: JSON.stringify(event), signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw Error('LIFECYCLE_HOST_REJECTED')
    }).catch(() => console.warn('G08_POWER_OBSERVATION_NOT_RECORDED'))
  }
  const suspend = () => emit('suspend'), resume = () => emit('resume')
  const dispose = () => {
    if (disposed) return
    disposed = true
    powerMonitor.removeListener('suspend', suspend); powerMonitor.removeListener('resume', resume)
    registrations.delete(powerMonitor)
  }
  powerMonitor.on('suspend', suspend); powerMonitor.on('resume', resume)
  const registration = { dispose, settled: () => delivery }
  registrations.set(powerMonitor, registration)
  return registration
}
module.exports = { registerSystemPower }
