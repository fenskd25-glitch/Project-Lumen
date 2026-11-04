import { readConfig } from '../../shared/config.js'
/** Fixed local transport to the AstrBot integration. Never a generation endpoint. */
export function createDeliveryClient({ config = readConfig, request = fetch, credential = () => process.env.DSH_DELIVERY_SECRET } = {}) {
  async function call(endpoint, body) {
    if (config().delivery?.enabled !== true) return { ok: false, reason: 'delivery_disabled' }
    const key = credential()
    if (typeof key !== 'string' || key.length < 32) return { ok: false, reason: 'delivery_not_configured' }
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 2000)
    try {
      const response = await request('http://127.0.0.1:6190/' + endpoint, { method: 'POST', redirect: 'error', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-lumen-Delivery': key }, body: JSON.stringify(body) })
      if (!response.ok) return { ok: false, reason: 'delivery_unavailable' }
      if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) return { ok: false, reason: 'delivery_invalid_response' }
      const chunks = []; let size = 0
      for await (const chunk of response.body) {
        size += chunk.length
        if (size > 524288) { controller.abort(); return { ok: false, reason: 'delivery_invalid_response' } }
        chunks.push(Buffer.from(chunk))
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch { return { ok: false, reason: 'delivery_unavailable' } }
    finally { clearTimeout(timer) }
  }
  return { enabled: () => config().delivery?.enabled === true, publish: turn => call('desktop', turn), inbox: () => call('inbox', {}), ack: id => call('ack', { id }) }
}
