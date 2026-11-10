import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import dns from 'node:dns/promises'
import net from 'node:net'
import { GvaError } from '../../renderer/ui/playback-errors.js'
import { validateSource } from './sources.mjs'

const REDIRECTS = new Set([301, 302, 303, 307, 308])
const DEFAULT_MAX_BYTES = 25 * 1024 * 1024
const MAX_REDIRECTS = 5

function hostAllowed(host, allowedHosts) {
  return allowedHosts.some(item => {
    const value = String(item || '').toLowerCase().replace(/\.$/, '')
    if (value.startsWith('*.')) {
      const suffix = value.slice(1)
      return host.endsWith(suffix) && host !== suffix.slice(1)
    }
    return host === value
  })
}

function ipv4Private(ip) {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return true
  const [a, b, c] = parts
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 198 && (b === 18 || b === 19))
    || (a === 192 && b === 0 && (c === 0 || c === 2))
    || (a === 198 && b === 51 && c === 100)
    || (a === 203 && b === 0 && c === 113)
}

function ipv6Private(ip) {
  const value = String(ip || '').toLowerCase()
  if (value === '::' || value === '::1') return true
  if (value.startsWith('::ffff:')) {
    const mapped = value.slice(7)
    return net.isIP(mapped) === 4 ? ipv4Private(mapped) : true
  }
  if (value.startsWith('fc') || value.startsWith('fd')) return true
  if (value.startsWith('fe')) return true
  if (value.startsWith('ff')) return true
  if (value.startsWith('2001:db8')) return true
  const first = parseInt(value.split(':')[0], 16)
  return !(first >= 0x2000 && first <= 0x3fff)
}

function isPrivateAddress(address, family) {
  return family === 6 ? ipv6Private(address) : ipv4Private(address)
}

export async function validateTarget(rawUrl, {
  allowedHosts = [],
  allowPrivateHosts = [],
  allowInsecureHosts = [],
  lookup = dns.lookup,
} = {}) {
  let url
  try {
    url = new URL(rawUrl)
  } catch {
    throw new GvaError('URL_INVALID', 'materialize', 'source URL is invalid')
  }
  if (url.username || url.password) throw new GvaError('URL_INVALID', 'materialize', 'credentials in URL are not allowed')
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '')
  if (!hostAllowed(host, allowedHosts)) throw new GvaError('HOST_NOT_ALLOWED', 'materialize', `host is not allowlisted: ${host}`)
  if (url.protocol === 'http:') {
    if (!allowInsecureHosts.includes(host)) throw new GvaError('INSECURE_URL', 'materialize', 'HTTP is only allowed for explicit test hosts')
  } else if (url.protocol !== 'https:') {
    throw new GvaError('INSECURE_URL', 'materialize', `unsupported protocol: ${url.protocol}`)
  }
  let addresses
  if (net.isIP(host)) {
    addresses = [{ address: host, family: net.isIP(host) }]
  } else {
    try {
      addresses = await lookup(host, { all: true, verbatim: true })
    } catch {
      throw new GvaError('HOST_UNRESOLVED', 'materialize', `host could not be resolved: ${host}`)
    }
    if (!Array.isArray(addresses)) addresses = [addresses]
  }
  if (!addresses.length) throw new GvaError('HOST_UNRESOLVED', 'materialize', `host has no address: ${host}`)
  if (!allowPrivateHosts.includes(host)) {
    for (const item of addresses) {
      if (isPrivateAddress(item.address, item.family)) {
        throw new GvaError('PRIVATE_ADDRESS', 'materialize', `host resolves to a non-public address: ${item.address}`)
      }
    }
  }
  return { url, host, addresses }
}

export function probeAudioFile(file, { ffprobe = 'ffprobe', maxDurationSeconds = 600 } = {}) {
  const fd = fs.openSync(file, 'r')
  const head = Buffer.alloc(16)
  try {
    fs.readSync(fd, head, 0, 16, 0)
  } finally {
    fs.closeSync(fd)
  }
  let format = null
  if (head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WAVE') format = 'wav'
  else if (head.toString('ascii', 0, 4) === 'fLaC') format = 'flac'
  else if (head.toString('ascii', 0, 4) === 'OggS') format = 'ogg'
  else if ((head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) format = 'mp3'
  if (!format) throw new GvaError('INVALID_AUDIO', 'materialize', 'downloaded file has no recognized audio magic')

  let payload
  try {
    const output = execFileSync(ffprobe, [
      '-v', 'error',
      '-show_entries', 'format=duration:stream=codec_type,sample_rate,channels,codec_name',
      '-of', 'json',
      file,
    ], { encoding: 'utf8', timeout: 20000, windowsHide: true })
    payload = JSON.parse(output)
  } catch (error) {
    throw new GvaError('PROBE_FAILED', 'materialize', `ffprobe failed: ${error.message}`)
  }
  const stream = payload.streams?.find(item => item.codec_type === 'audio')
  const duration = Number(payload.format?.duration)
  if (!stream || !Number.isFinite(duration) || duration <= 0) {
    throw new GvaError('INVALID_AUDIO', 'materialize', 'downloaded file has no valid audio stream/duration')
  }
  if (duration > maxDurationSeconds) {
    throw new GvaError('DURATION_TOO_LONG', 'materialize', `audio duration ${duration}s exceeds ${maxDurationSeconds}s`)
  }
  return {
    format,
    duration,
    sampleRate: Number(stream.sample_rate) || null,
    channels: Number(stream.channels) || null,
    codec: stream.codec_name || null,
  }
}

function sha256File(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

function existingEntry(library, source, expectedSha256) {
  return library.list().find(entry =>
    entry.authorized === true
    && entry.status === 'ready'
    && fs.existsSync(entry.path)
    && fs.statSync(entry.path).isFile()
    && ((source.url && entry.sourceUrl === source.url)
      || (expectedSha256 && entry.sha256 && entry.sha256.toLowerCase() === String(expectedSha256).toLowerCase())),
  ) || null
}

export function createMaterializer({
  tempRoot,
  library,
  allowedHosts = [],
  allowPrivateHosts = [],
  allowInsecureHosts = [],
  maxBytes = DEFAULT_MAX_BYTES,
  maxDurationSeconds = 600,
  timeoutMs = 30000,
  fetchImpl = globalThis.fetch,
  lookup = dns.lookup,
  fsImpl = fs,
  ffprobe = 'ffprobe',
  now = Date.now,
  userAgent = 'G-Voice-A-materializer/0.1',
} = {}) {
  if (!tempRoot || !library) throw new GvaError('CONFIG', 'materialize', 'tempRoot and library are required')
  fs.mkdirSync(tempRoot, { recursive: true })
  const inflight = new Map()

  async function run(source, { song, version, signal, expectedSha256 } = {}) {
    if (signal?.aborted) throw new GvaError('CANCELLED', 'materialize', 'materialization cancelled')
    const validated = validateSource(source, { song, version }, source.provider || 'online', { allowInsecureHosts })
    if (source.remote !== true) throw new GvaError('SOURCE_NOT_REMOTE', 'materialize', 'source is not a remote candidate')
    if (validated.processingAllowed !== true) throw new GvaError('SOURCE_NOT_AUTHORIZED', 'materialize', 'source does not allow processing')
    const expected = expectedSha256 || source.sha256 || null
    const existing = existingEntry(library, validated, expected)
    if (existing) return { status: 'existing', entry: existing }
    const target = await validateTarget(validated.url, { allowedHosts, allowPrivateHosts, allowInsecureHosts, lookup })

    const taskDir = fs.mkdtempSync(path.join(tempRoot, 'gva-'))
    const part = path.join(taskDir, 'download.part')
    let fd = null
    let published = null
    let createdTarget = false
    let registered = false
    const controller = new AbortController()
    let timedOut = false
    let cancelledByCaller = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    const onAbort = () => {
      cancelledByCaller = true
      controller.abort()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    try {
      fd = fsImpl.openSync(part, 'wx', 0o600)
      let current = target.url.toString()
      let response = null
      let hops = 0
      while (true) {
        response = await fetchImpl(current, {
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': userAgent },
        })
        if (REDIRECTS.has(response.status)) {
          if (hops >= MAX_REDIRECTS) throw new GvaError('REDIRECT_LIMIT', 'materialize', 'too many redirects')
          const location = response.headers.get('location')
          if (!location) throw new GvaError('REDIRECT_INVALID', 'materialize', 'redirect has no location')
          const next = new URL(location, current)
          await validateTarget(next.toString(), { allowedHosts, allowPrivateHosts, allowInsecureHosts, lookup })
          try { await response.body?.cancel() } catch {}
          current = next.toString()
          hops += 1
          continue
        }
        break
      }
      if (response.status !== 200) throw new GvaError('DOWNLOAD_HTTP_ERROR', 'materialize', `download returned HTTP ${response.status}`)
      const length = Number(response.headers.get('content-length'))
      if (Number.isFinite(length) && length > maxBytes) throw new GvaError('DOWNLOAD_TOO_LARGE', 'materialize', 'content-length exceeds the download limit')
      if (!response.body) throw new GvaError('DOWNLOAD_EMPTY', 'materialize', 'download has no body')
      const reader = response.body.getReader()
      let bytes = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        bytes += value.byteLength
        if (bytes > maxBytes) {
          try { await reader.cancel() } catch {}
          throw new GvaError('DOWNLOAD_TOO_LARGE', 'materialize', 'downloaded bytes exceed the limit')
        }
        const buffer = Buffer.from(value)
        let written = 0
        while (written < buffer.length) {
          let count
          try {
            count = fsImpl.writeSync(fd, buffer, written, buffer.length - written)
          } catch (error) {
            throw new GvaError('DOWNLOAD_WRITE_FAILED', 'materialize', `temporary file write failed: ${error.message}`)
          }
          if (!count || count <= 0) throw new GvaError('DOWNLOAD_WRITE_FAILED', 'materialize', 'temporary file write returned no progress')
          written += count
        }
      }
      fsImpl.fsyncSync(fd)
      fsImpl.closeSync(fd)
      fd = null
      const stat = fs.statSync(part)
      if (stat.size === 0) throw new GvaError('DOWNLOAD_EMPTY', 'materialize', 'downloaded file is empty')
      if (stat.size > maxBytes) throw new GvaError('DOWNLOAD_TOO_LARGE', 'materialize', 'downloaded file exceeds the limit')
      const probe = probeAudioFile(part, { ffprobe, maxDurationSeconds })
      const digest = sha256File(part)
      if (expected && digest.toLowerCase() !== String(expected).toLowerCase()) {
        throw new GvaError('HASH_MISMATCH', 'materialize', 'downloaded file hash does not match the expected hash')
      }
      const imports = path.join(library.root, 'imports')
      fs.mkdirSync(imports, { recursive: true })
      const targetPath = path.join(imports, `${digest}.${probe.format}`)
      if (fs.existsSync(targetPath)) {
        if (sha256File(targetPath) !== digest) throw new GvaError('TARGET_CONFLICT', 'materialize', 'target file already exists with different content')
      } else {
        fs.copyFileSync(part, targetPath)
        createdTarget = true
        try { fs.chmodSync(targetPath, 0o600) } catch {}
      }
      published = targetPath
      const relative = path.relative(library.root, targetPath).split(path.sep).join('/')
      try {
        const entry = library.add({
          title: validated.title,
          version: validated.version || null,
          filePath: relative,
          license: validated.license,
          authorized: true,
          source: 'online',
          duration: probe.duration,
          sampleRate: probe.sampleRate,
          channels: probe.channels,
          sourceUrl: validated.url,
          originalUrl: validated.originalUrl || null,
          author: validated.author || null,
          credit: validated.credit || null,
          processingAllowed: true,
          format: probe.format,
          materializedAt: now(),
          licenseLabel: source.license,
        })
        registered = true
        return {
          status: 'materialized',
          entry,
          bytes: stat.size,
          sha256: digest,
          format: probe.format,
          duration: probe.duration,
          source: {
            url: validated.url,
            originalUrl: validated.originalUrl || null,
            license: validated.license,
            author: validated.author || null,
            credit: validated.credit || null,
            processingAllowed: true,
          },
        }
      } catch (error) {
        if (error.code === 'DUPLICATE_CONTENT' || error.code === 'DUPLICATE_TITLE') {
          const again = existingEntry(library, validated, digest)
          if (again) {
            if (createdTarget) fs.rmSync(targetPath, { force: true })
            return { status: 'existing', entry: again }
          }
        }
        throw error
      }
    } catch (error) {
      if (fd !== null) {
        try { fsImpl.closeSync(fd) } catch {}
        fd = null
      }
      if (controller.signal.aborted) {
        if (timedOut) throw new GvaError('DOWNLOAD_TIMEOUT', 'materialize', 'download timed out')
        if (cancelledByCaller || signal?.aborted) throw new GvaError('CANCELLED', 'materialize', 'materialization cancelled')
      }
      throw error
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (!registered && createdTarget && published) {
        try { fs.rmSync(published, { force: true }) } catch {}
      }
      try { fs.rmSync(taskDir, { recursive: true, force: true }) } catch {}
    }
  }

  function materialize(source, options = {}) {
    const key = `${source?.url || ''}|${options.song || ''}|${options.version || ''}|${options.expectedSha256 || ''}`
    if (inflight.has(key)) return inflight.get(key)
    const promise = run(source, options).finally(() => inflight.delete(key))
    inflight.set(key, promise)
    return promise
  }

  function sweepStale({ olderThanMs = 24 * 60 * 60 * 1000 } = {}) {
    const removed = []
    for (const name of fs.readdirSync(tempRoot)) {
      if (!name.startsWith('gva-')) continue
      const file = path.join(tempRoot, name)
      try {
        const stat = fs.statSync(file)
        if (now() - stat.mtimeMs >= olderThanMs) {
          fs.rmSync(file, { recursive: true, force: true })
          removed.push(file)
        }
      } catch {}
    }
    return removed
  }

  return { materialize, sweepStale }
}
