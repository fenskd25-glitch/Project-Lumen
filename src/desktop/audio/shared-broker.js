import { createPlaybackBroker } from './playback-broker.mjs'

let shared = null

/** One broker for the host routes and the sing_song runtime. */
export function getSharedPlaybackBroker(options = {}) {
  if (!shared) shared = createPlaybackBroker(options)
  return shared
}

export function resetSharedPlaybackBroker() {
  try { shared?.close() } catch {}
  shared = null
}
