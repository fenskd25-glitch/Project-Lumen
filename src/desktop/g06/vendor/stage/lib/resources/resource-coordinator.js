import { randomUUID } from 'node:crypto'
import { createOllamaAdapter } from './ollama-adapter.js'
import { createResourceState, RESOURCE_STATES as S, MODEL_ID, IDLE_MS, resourceError } from './resource-contract.js'

export function createResourceCoordinator({ adapter = createOllamaAdapter(), now = Date.now,
  setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const state = createResourceState()
  let pendingReady = null, pendingUnload = null, timer = null, epoch = 0, disposed = false
  const snapshot = () => ({ ...state })
  const failure = (error, fallback) => {
    // Only internal reason codes; never store an exception message or raw result.
    state.lastError = ['ollama_request_failed', 'ollama_invalid_response', 'ollama_timeout', 'ollama_unavailable',
      'resource_invalid_observation', 'resource_load_unverified', 'resource_unload_unverified'].includes(error?.reason)
      ? error.reason : fallback
    state.verified = false
    return resourceError(state.lastError)
  }
  function cancelIdle() {
    epoch++
    if (timer !== null) clearTimer(timer)
    timer = null
  }
  async function inspect() {
    const observation = await adapter.inspect()
    if (observation?.modelId !== MODEL_ID || typeof observation.loaded !== 'boolean')
      throw resourceError('resource_invalid_observation')
    return observation.loaded
  }
  function prepare(load) {
    if (pendingReady) return pendingReady
    pendingReady = (async () => {
      try {
        let loaded = await inspect()
        state.verified = true
        if (!loaded && load) {
          state.state = S.MODEL_LOADING
          state.loadStartedAt = now()
          state.verified = false
          await adapter.load()
          loaded = await inspect()
          if (!loaded) throw resourceError('resource_load_unverified')
        }
        state.state = loaded ? S.MODEL_READY : S.MODEL_UNLOADED
        state.readyAt = loaded ? now() : null
        state.idleSince = null
        state.verified = true
        state.lastError = null
      } catch (error) {
        state.state = S.MODEL_UNLOADED
        state.readyAt = null
        throw failure(error, 'resource_load_failed')
      } finally { pendingReady = null }
    })()
    return pendingReady
  }
  async function initialize() {
    if (disposed) throw resourceError('resource_disposed')
    if (state.activeLeaseId || pendingUnload) throw resourceError('resource_busy')
    await prepare(false) // Fresh process probes reality; does not load on boot.
    return snapshot()
  }
  async function acquire() {
    if (disposed) throw resourceError('resource_disposed')
    if (state.activeLeaseId) throw resourceError('resource_busy')
    cancelIdle()
    if (pendingUnload) await pendingUnload
    if (disposed) throw resourceError('resource_disposed')
    // Recheck actual residency: Ollama may expire/evict a warm model itself.
    await prepare(true)
    // Boot inspection can be the shared pending operation; it never loads.
    if (state.state === S.MODEL_UNLOADED) await prepare(true)
    if (disposed) throw resourceError('resource_disposed')
    if (state.activeLeaseId) throw resourceError('resource_busy')
    const lease = Object.freeze({ id: randomUUID() })
    state.activeLeaseId = lease.id
    state.state = S.MODEL_BUSY
    state.idleSince = null
    return lease
  }
  function unload(expectedEpoch) {
    if (disposed || expectedEpoch !== epoch || state.activeLeaseId || state.state !== S.MODEL_IDLE || pendingReady || pendingUnload)
      return Promise.resolve(false)
    pendingUnload = (async () => {
      state.state = S.MODEL_UNLOADING
      state.unloadStartedAt = now()
      state.verified = false
      try {
        await adapter.unload()
        if (await inspect()) throw resourceError('resource_unload_unverified')
        state.state = S.MODEL_UNLOADED
        state.readyAt = null
        state.idleSince = null
        state.lastError = null
        state.verified = true
        return true
      } catch (error) {
        state.state = S.MODEL_IDLE
        failure(error, 'resource_unload_failed')
        return false // No unhandled rejection or infinite automatic retry loop.
      } finally { pendingUnload = null }
    })()
    return pendingUnload
  }
  function release(lease, { uncertain = false } = {}) {
    if (!lease || lease.id !== state.activeLeaseId) return false
    if (uncertain) {
      // HTTP abort/timeout is not evidence that the AstrBot worker has stopped.
      state.lastError = 'resource_completion_uncertain'
      state.verified = false
      return false
    }
    state.activeLeaseId = null
    state.state = S.MODEL_IDLE
    state.idleSince = now()
    cancelIdle()
    if (!disposed) {
      const expectedEpoch = epoch
      timer = setTimer(() => {
        if (expectedEpoch === epoch) timer = null
        return unload(expectedEpoch)
      }, IDLE_MS)
      timer?.unref?.()
    }
    return true
  }
  function dispose() { disposed = true; cancelIdle() }
  return Object.freeze({ initialize, acquire, release, snapshot, dispose })
}

// Ambiguous remote completion must not authorize idle unloading.
export const uncertainResourceCompletion = error => ['astrbot_timeout', 'astrbot_aborted',
  'astrbot_unavailable', 'astrbot_invalid_response', 'astrbot_upstream_error'].includes(error?.reason)
