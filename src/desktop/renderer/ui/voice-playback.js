import { createPlaybackRendererClient } from './playback-renderer-client.js'

export function attachVoicePlayback({ prepare, playPrepared, beforePlay }) {
  const client = createPlaybackRendererClient({
    pollMs: 1000,
    play: async (payload, { signal, onStarted, registerControls }) => {
      if (signal.aborted) throw new Error('播放已取消。')
      beforePlay()
      const prepared = prepare(payload)
      if (!prepared) throw new Error('音频载荷无法准备。')
      await playPrepared(prepared, { signal, onStarted, registerControls, deadlineAt: payload.deadlineAt })
    },
  })
  const stop = () => { client.prepareForPageHide();void client.stop().catch(()=>{}) }
  window.addEventListener('pagehide', stop)
  void client.start()
  return {
    client,
    suspend: () => client.suspend(),
    resume: () => client.resume(),
    cancelCurrent: () => client.cancelCurrent(),
    stop,
    async playFinishedAudio(payload) {
      const response = await fetch('/dsh-pet/sing-song/play', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: crypto.randomUUID(), payload }),
      })
      const result = await response.json()
      if (!response.ok || !result.played) throw new Error(result.error || '播放未完成。')
      return result
    },
  }
}
