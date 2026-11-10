import fs from 'node:fs'
import { GvaError } from '../../renderer/ui/playback-errors.js'

export const LICENSE_ALLOWLIST = new Set([
  'cc0', 'cc-by', 'cc-by-sa', 'public-domain', 'authorized', 'licensed', 'user-owned',
])

export function normalizeTitle(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[《》"“”'']/g, '')
    .replace(/\s+/g, '')
}

export function normalizeLicense(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-?\d+(?:\.\d+)*$/, '')
}

export function validateSource(source, request, provider, { allowInsecureHosts = [] } = {}) {
  if (!source || typeof source !== 'object') throw new GvaError('SOURCE_INVALID', 'source', 'source is missing')
  if (normalizeTitle(source.title) !== normalizeTitle(request.song)) {
    throw new GvaError('SOURCE_TITLE_MISMATCH', 'source', `source title does not match requested song: ${source.title}`)
  }
  if (request.version && source.version !== request.version) {
    throw new GvaError('SOURCE_VERSION_MISMATCH', 'source', `source version does not match: ${source.version ?? 'missing'}`)
  }
  if (source.authorized !== true) throw new GvaError('SOURCE_NOT_AUTHORIZED', 'source', 'source is not explicitly authorized')
  const license = normalizeLicense(source.license)
  if (!LICENSE_ALLOWLIST.has(license)) throw new GvaError('SOURCE_NOT_AUTHORIZED', 'source', `license not allowed: ${source.license}`)
  if (license.startsWith('cc-by') && !(source.author || source.credit)) {
    throw new GvaError('ATTRIBUTION_REQUIRED', 'source', 'CC-BY source must include author or credit')
  }
  const hasPath = typeof source.path === 'string' && source.path.length > 0
  const hasUrl = typeof source.url === 'string' && source.url.length > 0
  if (!hasPath && !hasUrl) throw new GvaError('SOURCE_INVALID', 'source', 'source has neither a local path nor a URL')
  if (hasPath) {
    if (!fs.existsSync(source.path) || !fs.statSync(source.path).isFile()) {
      throw new GvaError('SOURCE_INVALID', 'source', 'source audio file is missing')
    }
    if (!Number.isFinite(source.duration) || source.duration <= 0) {
      throw new GvaError('SOURCE_INVALID', 'source', 'source duration is invalid')
    }
    return {
      ...source,
      provider,
      license,
      path: source.path,
      remote: false,
      processingAllowed: source.processingAllowed !== false,
    }
  }
  let url
  try {
    url = new URL(source.url)
  } catch {
    throw new GvaError('SOURCE_INVALID', 'source', 'source URL is invalid')
  }
  if (url.protocol !== 'https:') {
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '')
    if (url.protocol !== 'http:' || !allowInsecureHosts.includes(host)) {
      throw new GvaError('SOURCE_INVALID', 'source', 'remote source must use HTTPS')
    }
  }
  if (source.processingAllowed !== true) {
    throw new GvaError('SOURCE_NOT_AUTHORIZED', 'source', 'remote source does not allow processing')
  }
  if (source.duration != null && (!Number.isFinite(source.duration) || source.duration <= 0)) {
    throw new GvaError('SOURCE_INVALID', 'source', 'remote source duration is invalid')
  }
  return {
    ...source,
    provider,
    license,
    path: null,
    remote: true,
  }
}

export function createLocalLibrary(entries = []) {
  return {
    entries,
    async find({ song, version }) {
      const matches = entries.filter(entry =>
        normalizeTitle(entry.title) === normalizeTitle(song)
        && (!version || entry.version === version)
        && entry.authorized === true,
      )
      if (matches.length === 0) return null
      if (matches.length > 1) throw new GvaError('AMBIGUOUS_SONG', 'source', 'local library has multiple authorized matches')
      return { ...matches[0], provider: 'local' }
    },
  }
}

export function createUnconfiguredOnlineProvider() {
  return {
    async search() {
      throw new GvaError('ONLINE_PROVIDER_NOT_CONFIGURED', 'source', 'no authorized online source provider is configured')
    },
  }
}

export function createSourceResolver({ online, local } = {}) {
  if (!local || typeof local.find !== 'function') throw new GvaError('CONFIG', 'source', 'local library is required')
  return {
    async resolve(request, { signal } = {}) {
      let onlineError = null
      if (online && typeof online.search === 'function') {
        try {
          const found = await online.search(request, { signal })
          if (found) {
            try {
              return validateSource(found, request, 'online')
            } catch (error) {
              onlineError = error
            }
          }
        } catch (error) {
          onlineError = error
        }
      }
      const localFound = await local.find(request, { signal })
      if (localFound) return validateSource(localFound, request, 'local')
      const detail = onlineError?.message ? ` online: ${onlineError.message}` : ''
      throw new GvaError('NO_AUTHORIZED_SOURCE', 'source', `no authorized source for ${request.song}${detail}`)
    },
  }
}
