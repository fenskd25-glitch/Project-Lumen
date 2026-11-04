import { MODEL_ID, resourceError } from './resource-contract.js'

const ORIGIN = 'http://127.0.0.1:11434'
const MAX_BYTES = 65536

// Transport injection is Host/test-only. No caller-supplied URL/model/options.
export function createOllamaAdapter(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some(key => key !== 'request') ||
      options.request !== undefined && typeof options.request !== 'function')
    throw resourceError('ollama_invalid_config')
  const request = options.request ?? fetch
  async function call(endpoint, body, timeoutMs) {
    try {
      const response = await request(ORIGIN + endpoint, {
        method: body ? 'POST' : 'GET', redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      })
      if (!response.ok) throw resourceError('ollama_request_failed')
      if (!response.body) throw resourceError('ollama_invalid_response')
      const reader = response.body.getReader(), chunks = []
      let size = 0
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          size += value.byteLength
          if (size > MAX_BYTES) throw resourceError('ollama_invalid_response')
          chunks.push(Buffer.from(value))
        }
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch (error) {
      // Never retain transport messages (they can contain headers/response data).
      const reason = ['ollama_request_failed', 'ollama_invalid_response'].includes(error?.reason)
        ? error.reason : error?.name === 'TimeoutError' || error?.name === 'AbortError'
          ? 'ollama_timeout' : 'ollama_unavailable'
      throw resourceError(reason)
    }
  }
  return Object.freeze({
    async inspect(...args) {
      if (args.length) throw resourceError('ollama_invalid_request')
      const data = await call('/api/ps', null, 5000)
      if (!Array.isArray(data?.models) || data.models.some(m => !m || typeof m.name !== 'string'))
        throw resourceError('ollama_invalid_response')
      return { modelId: MODEL_ID, loaded: data.models.some(m => m.name === MODEL_ID) }
    },
    async load(...args) {
      if (args.length) throw resourceError('ollama_invalid_request')
      const data = await call('/api/generate', { model: MODEL_ID, stream: false, keep_alive: '120s' }, 120000)
      if (data?.model !== MODEL_ID || data.done !== true) throw resourceError('ollama_invalid_response')
    },
    async unload(...args) {
      if (args.length) throw resourceError('ollama_invalid_request')
      const data = await call('/api/generate', { model: MODEL_ID, stream: false, keep_alive: 0 }, 15000)
      if (data?.model !== MODEL_ID || data.done !== true) throw resourceError('ollama_invalid_response')
    },
  })
}
