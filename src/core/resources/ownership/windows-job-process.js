import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import readline from 'node:readline'
import { ownershipError } from './ownership-contract.js'

// Private pipe, retained only by this process. Job names/proof JSON are not
// bearer credentials. Helper is launched only after external detection.
export async function createWindowsJobProcess({ helper, command, args, cwd, env, instanceId, generation }) {
  if (process.platform !== 'win32' || !path.isAbsolute(helper) || !fs.statSync(helper).isFile())
    throw ownershipError('job_helper_invalid')
  const host = spawn(helper, [], { windowsHide: true, shell: false, env, stdio: ['pipe', 'pipe', 'ignore'] })
  host.stdin.on('error', () => {})
  const lines = readline.createInterface({ input: host.stdout })
  const waiters = [], queued = []
  let ended = false, closing = null
  function rejectAll() { ended = true; for (const job of waiters.splice(0)) { clearTimeout(job.timer); job.reject(ownershipError('job_helper_exited')) } }
  host.once('error', rejectAll); host.once('exit', rejectAll)
  lines.on('line', line => {
    let message
    try { if (line.length > 8192) throw Error(); message = JSON.parse(line) } catch { rejectAll(); host.stdin.end(); return }
    const job = waiters.shift()
    if (job) { clearTimeout(job.timer); job.resolve(message) } else queued.push(message)
  })
  function next() {
    if (queued.length) return Promise.resolve(queued.shift())
    if (ended) return Promise.reject(ownershipError('job_helper_exited'))
    return new Promise((resolve, reject) => {
      const job = { resolve, reject, timer: setTimeout(() => { const index = waiters.indexOf(job); if (index >= 0) waiters.splice(index, 1); host.stdin.end(); reject(ownershipError('job_helper_timeout')) }, 10000) }
      waiters.push(job)
    })
  }
  host.stdin.write(JSON.stringify({ command, args, cwd, instanceId, generation }) + '\n')
  let ready
  try {
    ready = await next()
    if (ready.type === 'error' && /^job_[a-z0-9_]+$/.test(ready.reason)) throw ownershipError(ready.reason)
    if (ready.type !== 'ready' || ready.instanceId !== instanceId || ready.generation !== generation || ready.killOnClose !== true ||
      !Number.isInteger(ready.pid) || ready.pid <= 0 || ready.jobName !== `Local\\lumen.Ollama.${instanceId}.${generation}` ||
      !/^\d{1,20}$/.test(ready.processCreatedAtFileTime)) throw ownershipError('job_creation_unverified')
  } catch (error) { host.stdin.end(); throw ownershipError(error.reason || 'job_creation_failed') }
  const child = Object.assign(new EventEmitter(), { pid: ready.pid, exitCode: null, signalCode: null, killed: false,
    unref() { /* Keep the helper pipe supervised until explicit close/EOF. */ } })
  const runtimeControlProof = Object.freeze({ type: 'windows-job', jobName: ready.jobName, instanceId, generation,
    pid: ready.pid, processCreatedAtFileTime: ready.processCreatedAtFileTime, killOnClose: true })
  let serial = Promise.resolve()
  const call = operation => {
    const result = serial.then(async () => {
      if (ended) throw ownershipError('job_helper_exited')
      host.stdin.write(JSON.stringify({ operation, instanceId, generation, pid: child.pid }) + '\n')
      return next()
    })
    serial = result.catch(() => {})
    return result
  }
  host.once('exit', code => { child.exitCode = code; child.emit('exit', code) })
  return Object.freeze({ child, runtimeControlProof,
    async verify() { const result = await call('verify'); return result.type === 'verified' && result.valid === true },
    close() {
      if (closing) return closing
      closing = (async () => {
        try {
          if (ended) return false
          const result = await call('close')
          if (result.type !== 'closed' || result.exited !== true) throw ownershipError('job_close_unverified')
          return true
        } finally { host.stdin.end(); lines.close() }
      })()
      return closing
    },
  })
}

// Restart diagnostics only: open Job with QUERY access, never regain controller.
export async function inspectHistoricalJob(helper, proof) {
  if (!proof || proof.type !== 'windows-job' || proof.jobName !== `Local\\lumen.Ollama.${proof.instanceId}.${proof.generation}`)
    throw ownershipError('job_proof_invalid')
  const child = spawn(helper, ['--inspect'], { windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'] })
  child.stdin.on('error', () => {})
  const input = readline.createInterface({ input: child.stdout })
  const result = new Promise((resolve, reject) => {
    let done = false
    const timer = setTimeout(() => { child.stdin.end(); reject(ownershipError('job_inspection_timeout')) }, 10000)
    input.once('line', line => {
      try { const value = JSON.parse(line); if (typeof value.jobExists !== 'boolean' || value.controlRestored !== false) throw Error(); done = true; clearTimeout(timer); resolve(value) }
      catch { done = true; clearTimeout(timer); reject(ownershipError('job_inspection_invalid')) }
    })
    child.once('error', () => { clearTimeout(timer); reject(ownershipError('job_inspection_failed')) })
    child.once('exit', () => { clearTimeout(timer); input.close(); if (!done) reject(ownershipError('job_inspection_failed')) })
  })
  child.stdin.end(JSON.stringify(proof) + '\n')
  return result
}
