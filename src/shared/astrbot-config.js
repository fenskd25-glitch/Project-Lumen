export const ASTRBOT_DEFAULTS = Object.freeze({
  enabled: false, baseUrl: 'http://127.0.0.1:6185', username: 'lumen_next_primary',
  sessionId: 'lumen_desktop_main', configId: 'default', timeoutMs: 120000,
})

export function aiError(reason) { return Object.assign(new Error(reason), { reason }) }

/** Trusted assembly metadata only; never a user-message or Renderer field. */
export function validatePersonaBinding(value, identity) {
  const binding = validateIdentity(identity)
  if (!value || Object.keys(value).sort().join() !== 'characterId,configId,personaId,sha256' ||
      value.characterId !== binding.characterId ||
      !['configId','personaId'].every(k => typeof value[k] === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value[k]) && value[k] !== 'default') ||
      typeof value.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(value.sha256)) throw aiError('persona_binding_invalid')
  return Object.freeze({ ...value })
}

export function astrbotConfig(config) {
  const raw = config?.ai?.astrbot || {}
  const settings = Object.fromEntries(Object.entries(ASTRBOT_DEFAULTS).map(([key, value]) => [key, raw[key] ?? value]))
  if (settings.enabled !== true) throw aiError('ai_disabled')
  let url
  try { url = new URL(settings.baseUrl) } catch { throw aiError('astrbot_not_configured') }
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw aiError('astrbot_not_configured')
  for (const key of ['username', 'sessionId', 'configId']) {
    if (typeof settings[key] !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(settings[key])) throw aiError('astrbot_not_configured')
  }
  if (settings.username === 'admin' || !Number.isInteger(settings.timeoutMs) || settings.timeoutMs < 1 || settings.timeoutMs > 300000) throw aiError('astrbot_not_configured')
  return { ...settings, baseUrl: url.origin }
}
import { validateIdentity } from '../core/identity/contract.js'

