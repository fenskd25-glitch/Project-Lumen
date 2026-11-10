import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { GvaError, asGvaError } from '../../renderer/ui/playback-errors.js'
import { routeRequest } from './intent.mjs'
import { chooseSegment } from './segment.mjs'
import { assertWav } from './audio.mjs'
import { normalizeTitle } from './sources.mjs'

const ACTIVE = new Set(['queued', 'resolving_source', 'segmenting', 'separating', 'converting', 'mixing', 'playing'])
const DEFAULT_TIMEOUTS = {
  source: 30000,
  segmenting: 5000,
  separating: 600000,
  converting: 900000,
  mixing: 120000,
  playing: 30000,
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

function raceWithAbort(promise, ms, signal, stage) {
  return new Promise((resolve, reject) => {
    let settled = false
    let timer
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      fn(value)
    }
    const onAbort = () => finish(reject, new GvaError('CANCELLED', stage, 'job cancelled'))
    timer = setTimeout(() => finish(reject, new GvaError('TIMEOUT', stage, `${stage} timed out after ${ms}ms`)), ms)
    if (signal?.aborted) {
      onAbort()
      return
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    Promise.resolve(promise).then(
      value => finish(resolve, value),
      error => finish(reject, error),
    )
  })
}

export function createOrchestrator({
  root,
  sources,
  separator,
  converter,
  mixer,
  player,
  now = Date.now,
  timeouts = {},
  totalTimeoutMs = 1800000,
  segmentOptions = {},
} = {}) {
  if (!root) throw new GvaError('CONFIG', 'config', 'root is required')
  if (!sources || !separator || !converter || !mixer || !player) {
    throw new GvaError('CONFIG', 'config', 'sources/separator/converter/mixer/player are required')
  }
  const workRoot = path.join(root, 'work')
  const finalRoot = path.join(root, 'final')
  fs.mkdirSync(workRoot, { recursive: true })
  fs.mkdirSync(finalRoot, { recursive: true })
  const limits = { ...DEFAULT_TIMEOUTS, ...timeouts }
  const jobs = new Map()
  const completedByKey = new Map()
  let activeJobId = null

  function keyOf(request) {
    return `${normalizeTitle(request.song)}::${request.version || ''}::${request.sessionId || ''}`
  }

  function snapshot(job) {
    return {
      id: job.id,
      song: job.request.song,
      version: job.request.version,
      status: job.status,
      stage: job.stage,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      result: clone(job.result),
      error: clone(job.error),
    }
  }

  function cancelStage(job) {
    try {
      job.controller?.abort()
    } catch {}
    for (const adapter of [separator, converter, mixer, player]) {
      try {
        adapter?.cancel?.()
      } catch {}
      try {
        adapter?.stop?.()
      } catch {}
    }
  }

  async function step(job, status, stage, fn, timeoutMs) {
    if (job.cancelled) throw new GvaError('CANCELLED', stage, 'job cancelled')
    job.status = status
    job.stage = stage
    job.updatedAt = now()
    const remaining = job.deadline - now()
    const ms = Math.min(timeoutMs, remaining)
    if (ms <= 0) throw new GvaError('TIMEOUT', stage, 'overall job timeout')
    const value = await raceWithAbort(Promise.resolve().then(fn), ms, job.controller.signal, stage)
    if (job.cancelled) throw new GvaError('CANCELLED', stage, 'job cancelled')
    return value
  }

  async function run(job) {
    try {
      const source = await step(job, 'resolving_source', 'source', () => sources.resolve(job.request, { signal: job.controller.signal }), limits.source)
      if (!source.path) throw new GvaError('SOURCE_NOT_MATERIALIZED', 'source', 'remote source requires a download/materialization step')
      const segment = await step(job, 'segmenting', 'segmenting', () => chooseSegment({ ...segmentOptions, duration: source.duration, structure: source.structure }), limits.segmenting)
      const separated = await step(job, 'separating', 'separating', () => separator.separate({
        inputPath: source.path,
        outputDir: path.join(job.workDir, 'separation'),
        model: separator.model,
        segment,
        signal: job.controller.signal,
      }), limits.separating)
      assertWav(separated?.vocalPath, 'separating')
      assertWav(separated?.instrumentalPath, 'separating')
      const converted = await step(job, 'converting', 'converting', () => converter.convert({
        vocalPath: separated.vocalPath,
        outputDir: path.join(job.workDir, 'converted'),
        signal: job.controller.signal,
      }), limits.converting)
      assertWav(converted?.path, 'converting')
      const mixed = await step(job, 'mixing', 'mixing', () => mixer.mix({
        vocalPath: converted.path,
        instrumentalPath: separated.instrumentalPath,
        outputPath: path.join(job.workDir, 'mix.wav'),
        signal: job.controller.signal,
      }), limits.mixing)
      assertWav(mixed?.path, 'mixing')
      try {
        fs.copyFileSync(mixed.path, job.finalPath)
      } catch (error) {
        throw new GvaError('MIX_FAILED', 'mixing', `could not persist final mix: ${error.message}`)
      }
      const played = await step(job, 'playing', 'playing', () => player.play({
        audioPath: job.finalPath,
        jobId: job.id,
        sessionId: job.request.sessionId,
        signal: job.controller.signal,
      }), limits.playing)
      if (played?.played !== true) throw new GvaError('PLAYBACK_FAILED', 'playing', 'playback was not confirmed')
      job.status = 'completed'
      job.stage = 'completed'
      job.result = {
        jobId: job.id,
        song: job.request.song,
        version: job.request.version,
        source: {
          provider: source.provider,
          title: source.title,
          license: source.license,
          path: source.path,
        },
        segment,
        finalPath: job.finalPath,
        duration: segment.duration,
        played: played?.played === true,
      }
      completedByKey.set(job.key, snapshot(job))
    } catch (error) {
      if (job.cancelled) {
        job.status = 'cancelled'
        job.error = { code: 'CANCELLED', stage: job.stage, message: 'job cancelled' }
      } else {
        const gva = asGvaError(error, job.stage || 'internal')
        job.status = 'failed'
        job.error = { code: gva.code, stage: gva.stage, message: gva.message }
      }
      cancelStage(job)
    } finally {
      // This installed workflow retains bounded job audio/logs for failure audit.
      // A failed playback never authorizes deleting the conversion evidence.
      if (activeJobId === job.id) activeJobId = null
      job.updatedAt = now()
      job._done(snapshot(job))
    }
  }

  function submit(input) {
    const route = typeof input === 'string'
      ? routeRequest(input)
      : { kind: input?.kind || 'singing', ...input }
    if (route.kind !== 'singing') return { kind: 'chat' }
    const request = {
      song: String(route.song || route.text || '').trim(),
      version: route.version ? String(route.version) : undefined,
      sessionId: route.sessionId ? String(route.sessionId) : undefined,
    }
    if (!request.song) throw new GvaError('INVALID_REQUEST', 'request', 'song is required')
    const key = keyOf(request)
    if (activeJobId) {
      const active = jobs.get(activeJobId)
      if (active?.key === key) return { kind: 'in_progress', job: snapshot(active), done: active.done }
      return { kind: 'busy', activeJobId }
    }
    if (completedByKey.has(key)) {
      const cached = completedByKey.get(key)
      return { kind: 'cached', job: cached, done: Promise.resolve(cached) }
    }
    const job = {
      id: randomUUID(),
      request,
      key,
      status: 'queued',
      stage: null,
      createdAt: now(),
      updatedAt: now(),
      deadline: now() + totalTimeoutMs,
      cancelled: false,
      result: null,
      error: null,
      workDir: path.join(workRoot, key.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60) + '-' + randomUUID()),
      finalPath: null,
    }
    job.finalPath = path.join(finalRoot, `${job.id}.wav`)
    job.controller = new AbortController()
    job.done = new Promise(resolve => {
      job._done = resolve
    })
    jobs.set(job.id, job)
    activeJobId = job.id
    void run(job)
    return { kind: 'accepted', job: snapshot(job), done: job.done }
  }

  function cancel(jobId) {
    const job = jobs.get(jobId)
    if (!job || !ACTIVE.has(job.status)) return false
    job.cancelled = true
    job.updatedAt = now()
    cancelStage(job)
    return true
  }

  function get(jobId) {
    const job = jobs.get(jobId)
    return job ? snapshot(job) : null
  }

  function list() {
    return [...jobs.values()].map(snapshot)
  }

  return { submit, cancel, get, list }
}
