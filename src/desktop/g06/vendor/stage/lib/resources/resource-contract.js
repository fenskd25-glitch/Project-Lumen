export const MODEL_ID = 'qwen3:8b'
export const IDLE_MS = 120000
export const RESOURCE_STATES = Object.freeze({
  MODEL_UNLOADED: 'MODEL_UNLOADED', MODEL_LOADING: 'MODEL_LOADING',
  MODEL_READY: 'MODEL_READY', MODEL_BUSY: 'MODEL_BUSY',
  MODEL_IDLE: 'MODEL_IDLE', MODEL_UNLOADING: 'MODEL_UNLOADING',
})

// Ephemeral metadata only. No persisted state, prompts or credentials.
export function createResourceState() {
  return { state: RESOURCE_STATES.MODEL_UNLOADED, modelId: MODEL_ID,
    activeLeaseId: null, loadStartedAt: null, readyAt: null, idleSince: null,
    unloadStartedAt: null, lastError: null, verified: false }
}
export function resourceError(reason) {
  return Object.assign(new Error(reason), { reason })
}
