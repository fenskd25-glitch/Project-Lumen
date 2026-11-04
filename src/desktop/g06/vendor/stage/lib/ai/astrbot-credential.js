import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { aiError } from './astrbot-config.js'

const helper = fileURLToPath(new URL('../../launcher/astrbot-api-key.py', import.meta.url))
export function localIssuer(config) {
  return command => new Promise((resolve, reject) => {
    const child = spawn(config.python, ['-I', helper, config.root], {
      cwd: config.root, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, ASTRBOT_ROOT: config.root },
    })
    let output = '', failed = false
    const fail = () => { failed = true; reject(aiError('astrbot_not_configured')) }
    const timer = setTimeout(() => { child.kill(); fail() }, 15000)
    child.on('error', () => { clearTimeout(timer); fail() })
    child.stdin.on('error', fail)
    child.stdout.on('data', chunk => {
      output += chunk.toString('utf8')
      if (output.length > 4096) { child.kill(); fail() }
    })
    child.on('close', code => {
      clearTimeout(timer)
      if (failed) return
      try { if (code !== 0) throw Error(); resolve(JSON.parse(output)) }
      catch { fail() }
      finally { output = '' }
    })
    child.stdin.end(JSON.stringify(command))
  })
}

// One Host-local lease; no disk cache and no Renderer channel.
export function createAstrbotCredential({ issue, origin, now = Date.now } = {}) {
  let lease = null, pending = null
  const credential = async settings => {
    if (settings.baseUrl !== origin) throw aiError('astrbot_not_configured')
    if (pending) return pending
    if (lease && lease.expiresAt - now() > 60000) return lease.key
    pending = (async () => {
      const next = await issue({ operation: 'issue' })
      if (typeof next.api_key !== 'string' || !next.api_key.startsWith('abk_') ||
          typeof next.key_id !== 'string' || next.scopes?.join() !== 'chat' ||
          !Number.isFinite(Date.parse(next.expires_at)) || Date.parse(next.expires_at) - now() <= 60000)
        throw aiError('astrbot_not_configured')
      const previous = lease
      lease = { key: next.api_key, id: next.key_id, expiresAt: Date.parse(next.expires_at) }
      if (previous) await issue({ operation: 'revoke', key_id: previous.id })
      return lease.key
    })()
    try { return await pending } finally { pending = null }
  }
  credential.refresh = async (rejected, settings) => {
    if (lease?.key === rejected) lease.expiresAt = 0
    return credential(settings)
  }
  return credential
}

let managed = null
export async function astrbotCredential(settings) {
  if (!process.env.DSH_ASTRBOT_LOCAL_ISSUER) return process.env.DSH_ASTRBOT_API_KEY
  if (!managed) {
    try {
      const config = JSON.parse(process.env.DSH_ASTRBOT_LOCAL_ISSUER)
      if (!path.isAbsolute(config.python) || !path.isAbsolute(config.root)) throw Error()
      managed = createAstrbotCredential({ issue: localIssuer(config), origin: config.origin })
    } catch { throw aiError('astrbot_not_configured') }
  }
  return managed(settings)
}
astrbotCredential.refresh = (key, settings) => managed ? managed.refresh(key, settings) : key
