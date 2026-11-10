import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { assertCurrentOwnershipSnapshot, createOwnershipState, ownershipError, validateOwnershipRecord } from './ownership-contract.js'

const MAX_BYTES = 8192
const fail = reason => { throw ownershipError(reason) }
function noLinks(file) {
  for (let current = path.resolve(file);; current = path.dirname(current)) {
    try { if (fs.lstatSync(current).isSymbolicLink()) fail('ownership_path_invalid') }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    if (path.dirname(current) === current) break
  }
}

export function createOwnershipStore(file, { instanceId, generation }) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) fail('ownership_path_invalid')
  const unknown = createOwnershipState({ instanceId, generation })
  let expected
  function read() {
    noLinks(file)
    try {
      const stat = fs.lstatSync(file)
      if (!stat.isFile() || stat.size > MAX_BYTES) fail('ownership_archive_invalid')
      const text = fs.readFileSync(file, 'utf8')
      if (Buffer.byteLength(text) > MAX_BYTES) fail('ownership_archive_invalid')
      return text
    } catch (error) {
      if (error.code === 'ENOENT') return null
      if (error.reason) throw error
      fail('ownership_store_unavailable')
    }
  }
  function validate(text) {
    if (text === null) return
    let record
    try { record = JSON.parse(text) } catch { fail('ownership_archive_invalid') }
    validateOwnershipRecord(record, { instanceId, generation })
  }
  function unchanged() { if (read() !== expected) fail('ownership_store_changed') }
  return Object.freeze({
    load() {
      const text = read()
      validate(text)
      expected = text
      // All disk states are historical. No handles, proof or current authority
      // survive a restart; even a valid OWNED record yields UNKNOWN.
      return Object.freeze({ ...unknown })
    },
    save(record) {
      assertCurrentOwnershipSnapshot(record)
      validateOwnershipRecord(record, { instanceId, generation })
      const text = JSON.stringify(record)
      if (Buffer.byteLength(text) > MAX_BYTES) fail('ownership_archive_invalid')
      if (expected === undefined) { const existing = read(); validate(existing); expected = existing }
      unchanged()
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
      noLinks(file)
      const temporary = file + '.' + randomUUID() + '.tmp'
      let fd
      try {
        fd = fs.openSync(temporary, 'wx', 0o600)
        fs.writeFileSync(fd, text)
        fs.fsyncSync(fd)
        fs.closeSync(fd); fd = undefined
        unchanged()
        fs.renameSync(temporary, file)
        expected = text
      } finally {
        if (fd !== undefined) fs.closeSync(fd)
        try { fs.unlinkSync(temporary) } catch {}
      }
    },
  })
}
