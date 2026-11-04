import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const fail = code => { throw Object.assign(Error(code), {code}) }

/** Role identifiers are not credentials, client IDs, sessions or run IDs. */
export function validateIdentity(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join() !== 'characterId,instanceId,userId,version' ||
      value.version !== 1 || typeof value.characterId !== 'string' || !/^[a-z0-9_-]{1,64}$/.test(value.characterId) ||
      typeof value.userId !== 'string' || !uuid.test(value.userId) ||
      typeof value.instanceId !== 'string' || !uuid.test(value.instanceId)) fail('identity_contract_invalid')
  return Object.freeze({version:1,characterId:value.characterId,userId:value.userId,instanceId:value.instanceId})
}

export function matchIdentity(left, right) {
  const a = validateIdentity(left), b = validateIdentity(right)
  return a.characterId === b.characterId && a.userId === b.userId && a.instanceId === b.instanceId
}

function safePath(file, io) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) fail('identity_path_invalid')
  for (let p = file; ; p = path.dirname(p)) {
    try { if (io.lstatSync(p).isSymbolicLink()) fail('identity_path_invalid') }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    if (path.dirname(p) === p) break
  }
  if (!io.lstatSync(path.dirname(file)).isDirectory()) fail('identity_path_invalid')
}

function read(file, limit, io) {
  safePath(file, io)
  let stat
  try { stat = io.lstatSync(file) } catch { fail('identity_file_missing') }
  if (!stat.isFile() || stat.size > limit) fail('identity_file_invalid')
  try { return JSON.parse(io.readFileSync(file, 'utf8')) } catch { fail('identity_file_invalid') }
}

function exclusive(file, value, io) {
  safePath(file, io)
  const fd = io.openSync(file, 'wx', 0o600)
  try { io.writeFileSync(fd, JSON.stringify(value)); io.fsyncSync(fd) }
  finally { io.closeSync(fd) }
}

/** Initial assembly only. A partial initialization marker is intentionally retained. */
export function createIdentity({file,characterId,instanceId,phase,io=fs,generateId=randomUUID} = {}) {
  if (phase !== 'init') fail('identity_initialization_only')
  safePath(file, io)
  const marker = file + '.initialized'
  safePath(marker, io)
  if (io.existsSync(file) || io.existsSync(marker)) fail('identity_already_initialized')
  const identity = validateIdentity({version:1,characterId,userId:generateId(),instanceId:instanceId ?? generateId()})
  exclusive(marker, {version:1}, io)
  exclusive(file, identity, io)
  return identity
}

/** Expected identity must come from the trusted assembly binding, never the Renderer. */
export function loadIdentity({file,expected,io=fs} = {}) {
  const binding = validateIdentity(expected)
  const marker = read(file + '.initialized', 128, io)
  if (!marker || Object.keys(marker).join() !== 'version' || marker.version !== 1) fail('identity_marker_invalid')
  const identity = validateIdentity(read(file, 2048, io))
  if (!matchIdentity(identity, binding)) fail('identity_binding_conflict')
  return identity
}
