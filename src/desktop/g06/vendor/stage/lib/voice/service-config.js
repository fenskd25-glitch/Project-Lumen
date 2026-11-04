/** Trusted Host configuration shared by process management and the TTS proxy. */
export const SERVICE_DEFAULTS = Object.freeze({ rootDir: '', autoStart: false, host: '127.0.0.1', port: 9880, startupTimeoutMs: 90000 })
export function serviceConfig(config) {
  const service = { ...SERVICE_DEFAULTS, ...config?.voice?.service }
  if (!['127.0.0.1', 'localhost'].includes(service.host)) throw Object.assign(new Error('invalid_service_host'), { reason: 'invalid_service_host' })
  if (!Number.isInteger(service.port) || service.port < 1024 || service.port > 65535) throw Object.assign(new Error('invalid_service_port'), { reason: 'invalid_service_port' })
  if (typeof service.autoStart !== 'boolean' || !Number.isInteger(service.startupTimeoutMs) || service.startupTimeoutMs < 1000 || service.startupTimeoutMs > 300000) throw Object.assign(new Error('invalid_service_config'), { reason: 'invalid_service_config' })
  // Canonical IPv4 loopback also avoids localhost/IPv6 bind ambiguity on Windows.
  return { ...service, host: '127.0.0.1', upstream: `http://127.0.0.1:${service.port}/tts` }
}
