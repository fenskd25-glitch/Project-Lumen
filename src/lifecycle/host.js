import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const hostLifecycle = Symbol.for('dshpet.host-lifecycle')

// Same append-only JSONL primitive as the existing Host trace. No chat data.
export function readTimeline(file) {
  if (!fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
}

export function getHostLifecycle({ file, processImpl = process, now = Date.now }) {
  if (processImpl[hostLifecycle]) return processImpl[hostLifecycle]
  const runId = randomUUID()
  let sequence = readTimeline(file).at(-1)?.sequence ?? 0
  let signal = null
  function append(type, source = {}) {
    const event = { version: 1, sequence: sequence + 1, runId, type, at: now(), ...source }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.appendFileSync(file, JSON.stringify(event) + '\n', { mode: 0o600, flush: true })
    sequence = event.sequence
    return event
  }
  append('start')
  const sigint = () => { signal = 'SIGINT' }
  const sigterm = () => { signal = 'SIGTERM' }
  const exit = code => {
    // Observe the existing SDK shutdown; never intercept exit or invent an end
    // after a crash/forced kill. SIGINT's normal SDK cleanup exits with 130.
    if (code === 0 || (code === 130 && signal === 'SIGINT')) {
      try { append('end', { reason: signal ?? 'exit' }) }
      catch { console.warn('G08_LIFECYCLE_APPEND_FAILED') }
    }
  }
  processImpl.on('SIGINT', sigint)
  processImpl.on('SIGTERM', sigterm)
  processImpl.once('exit', exit)
  const journal = { runId, append, read: () => readTimeline(file) }
  processImpl[hostLifecycle] = journal
  return journal
}

export function installHostLifecycle({ guard, json, file, processImpl, now }) {
  const journal = getHostLifecycle({ file, processImpl, now })
  guard.route('exact', '/dsh-pet/lifecycle', async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'GET') {
      res.end(JSON.stringify({ ok: true, runId: journal.runId, events: journal.read() }))
      return
    }
    if (req.method !== 'POST') { res.statusCode = 405; res.end(); return }
    const value = await json(req, res)
    if (!value) return
    if (!['suspend', 'resume'].includes(value.type) || !Number.isSafeInteger(value.sequence) || value.sequence < 1 ||
        !Number.isFinite(value.at) || !/^[a-f0-9-]{36}$/.test(value.observerId ?? '') ||
        Object.keys(value).some(key => !['type','sequence','at','observerId'].includes(key))) {
      res.statusCode = 400; res.end(JSON.stringify({ ok: false, code: 'INVALID_POWER_OBSERVATION' })); return
    }
    const event = journal.append(value.type === 'suspend' ? 'sleep' : 'wake', {
      source: 'electron-power-monitor', observerId: value.observerId,
      sourceSequence: value.sequence, sourceAt: value.at,
    })
    res.end(JSON.stringify({ ok: true, runId: event.runId, sequence: event.sequence }))
  })
  return journal
}
