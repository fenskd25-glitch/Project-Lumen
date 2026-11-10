import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { GvaError } from '../../renderer/ui/playback-errors.js'
import { probeAudioFile } from './materialize.mjs'

function isInside(root, candidate) {
  const r = path.resolve(root).toLowerCase()
  const c = path.resolve(candidate).toLowerCase()
  return c === r || c.startsWith(r + path.sep)
}

function assertNoSymlinkComponents(root, target) {
  const relative = path.relative(root, target)
  let current = root
  for (const part of relative.split(path.sep)) {
    if (!part || part === '.') continue
    current = path.join(current, part)
    if (!fs.existsSync(current)) break
    if (fs.lstatSync(current).isSymbolicLink()) throw new GvaError('OUTPUT_PATH_INVALID', 'mixing', 'symbolic link in output path')
  }
}

function defaultKillTree(child) {
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    } else {
      child.kill('SIGKILL')
    }
  } catch {
    try { child.kill('SIGKILL') } catch {}
  }
}

function validateInput(file, stage, label) {
  let stat
  try {
    stat = fs.lstatSync(file)
  } catch {
    throw new GvaError('INPUT_INVALID', stage, `${label} is missing`)
  }
  if (!stat.isFile() || stat.isSymbolicLink()) throw new GvaError('INPUT_INVALID', stage, `${label} is not a regular file`)
  try {
    return probeAudioFile(file)
  } catch (error) {
    throw new GvaError('INPUT_INVALID', stage, `${label} is not valid audio: ${error.message}`)
  }
}

function measureVolume(ffmpeg, file) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-nostdin', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true })
  if (result.status !== 0) throw new GvaError('VOLUME_CHECK_FAILED', 'mixing', `volumedetect failed: ${(result.stderr || '').slice(-500)}`)
  const read = name => {
    const match = new RegExp(`${name}:\\s*(-?(?:\\d+(?:\\.\\d+)?|inf))\\s*dB`, 'i').exec(result.stderr || '')
    if (!match) return null
    return match[1].toLowerCase() === '-inf' || match[1].toLowerCase() === 'inf' ? -Infinity : Number(match[1])
  }
  const maxDb = read('max_volume')
  const meanDb = read('mean_volume')
  if (maxDb === null || meanDb === null) throw new GvaError('VOLUME_CHECK_FAILED', 'mixing', 'volumedetect did not report max/mean volume')
  return { maxDb, meanDb }
}

function measureLeadingSilence(ffmpeg, file) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-nostdin', '-i', file, '-af', 'silencedetect=noise=-50dB:d=0.05', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true })
  if (result.status !== 0) throw new GvaError('ALIGNMENT_CHECK_FAILED', 'mixing', `silencedetect failed: ${(result.stderr || '').slice(-500)}`)
  let initial = false
  let leading = 0
  for (const line of String(result.stderr || '').split(/\r?\n/)) {
    const start = /silence_start:\s*(-?[\d.]+)/.exec(line)
    if (start && Number(start[1]) <= 0.001) initial = true
    const end = /silence_end:\s*([\d.]+)/.exec(line)
    if (end && initial && leading === 0) leading = Number(end[1])
  }
  return leading
}

export function createFfmpegMixer({
  allowedRoot,
  ffmpeg = 'ffmpeg',
  timeoutMs = 120000,
  normalize = true,
  limiter = true,
  realtime = false,
  maxPeakLinear = 0.99,
  silenceThresholdDb = -60,
  offsetToleranceSeconds = 0.25,
  spawnImpl = spawn,
  killTree = defaultKillTree,
} = {}) {
  if (!allowedRoot || !fs.existsSync(allowedRoot) || !fs.statSync(allowedRoot).isDirectory()) {
    throw new GvaError('CONFIG', 'mixing', 'allowedRoot must be an existing directory')
  }
  const root = fs.realpathSync.native(path.resolve(allowedRoot))
  let running = false
  let child = null
  let current = null

  function cancel() {
    if (!running || !current) return false
    current.terminate('CANCELLED')
    return true
  }

  async function mix({ vocalPath, instrumentalPath, outputPath, signal } = {}) {
    if (running) throw new GvaError('BUSY', 'mixing', 'another FFmpeg mix is already running')
    if (signal?.aborted) throw new GvaError('CANCELLED', 'mixing', 'mix cancelled')
    const vocal = path.resolve(String(vocalPath || ''))
    const instrumental = path.resolve(String(instrumentalPath || ''))
    const output = path.resolve(String(outputPath || ''))
    const vocalInfo = validateInput(vocal, 'mixing', 'converted vocal')
    const instrumentalInfo = validateInput(instrumental, 'mixing', 'instrumental')
    const inputTolerance = Math.max(0.5, Math.max(vocalInfo.duration, instrumentalInfo.duration) * 0.05)
    if (Math.abs(vocalInfo.duration - instrumentalInfo.duration) > inputTolerance) {
      throw new GvaError('DURATION_MISMATCH', 'mixing', `vocal ${vocalInfo.duration}s and instrumental ${instrumentalInfo.duration}s differ too much`)
    }
    const vocalVolume = measureVolume(ffmpeg, vocal)
    const instrumentalVolume = measureVolume(ffmpeg, instrumental)
    if (vocalVolume.maxDb <= silenceThresholdDb || vocalVolume.meanDb <= silenceThresholdDb) {
      throw new GvaError('INPUT_SILENT', 'mixing', 'converted vocal is silent or near-silent')
    }
    if (instrumentalVolume.maxDb <= silenceThresholdDb || instrumentalVolume.meanDb <= silenceThresholdDb) {
      throw new GvaError('INPUT_SILENT', 'mixing', 'instrumental is silent or near-silent')
    }
    const vocalLead = measureLeadingSilence(ffmpeg, vocal)
    const instrumentalLead = measureLeadingSilence(ffmpeg, instrumental)
    if (Math.abs(vocalLead - instrumentalLead) > offsetToleranceSeconds) {
      throw new GvaError('OFFSET_MISMATCH', 'mixing', `leading silence differs: vocal ${vocalLead}s, instrumental ${instrumentalLead}s`)
    }
    if (!isInside(root, output)) throw new GvaError('OUTPUT_PATH_OUTSIDE', 'mixing', 'output path escapes allowedRoot')
    if (!output.toLowerCase().endsWith('.wav')) throw new GvaError('OUTPUT_INVALID', 'mixing', 'output must be a WAV file')
    if (fs.existsSync(output)) throw new GvaError('OUTPUT_EXISTS', 'mixing', 'output file already exists')
    assertNoSymlinkComponents(root, output)
    fs.mkdirSync(path.dirname(output), { recursive: true })
    const taskDir = fs.mkdtempSync(path.join(path.dirname(output), 'mix-'))
    const tempOutput = path.join(taskDir, 'mix.wav')
    const expected = Math.min(vocalInfo.duration, instrumentalInfo.duration)
    const filter = [
      '[0:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.0[v]',
      '[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.8[i]',
      `[v][i]amix=inputs=2:duration=shortest:dropout_transition=0:normalize=0${normalize ? ',loudnorm=I=-16:TP=-1.5:LRA=11' : ''}${limiter ? ',alimiter=limit=0.98' : ''}[out]`,
    ].join(';')
    const args = ['-hide_banner', '-nostdin', '-y']
    if (realtime) args.push('-re')
    args.push('-i', vocal)
    if (realtime) args.push('-re')
    args.push('-i', instrumental, '-filter_complex', filter, '-map', '[out]', '-ar', '44100', '-ac', '2', '-c:a', 'pcm_s16le', tempOutput)
    running = true
    let termination = null

    return new Promise((resolve, reject) => {
      let settled = false
      let timer = null
      let secondary = null
      let stderrTail = ''
      const finish = (error, value) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        clearTimeout(secondary)
        signal?.removeEventListener?.('abort', onAbort)
        running = false
        child = null
        current = null
        if (error) {
          try { fs.rmSync(taskDir, { recursive: true, force: true }) } catch {}
          try { if (fs.existsSync(output)) fs.rmSync(output, { force: true }) } catch {}
          reject(error)
        } else {
          try { fs.rmSync(taskDir, { recursive: true, force: true }) } catch {}
          resolve(value)
        }
      }
      const terminate = reason => {
        if (settled) return
        termination = reason
        if (child) {
          try { killTree(child) } catch {}
        }
        if (!secondary) {
          secondary = setTimeout(() => finish(new GvaError(reason === 'TIMEOUT' ? 'TIMEOUT' : 'CANCELLED', 'mixing', 'FFmpeg did not exit after termination')), 2000)
        }
      }
      current = { terminate }
      const onAbort = () => terminate('CANCELLED')
      signal?.addEventListener('abort', onAbort, { once: true })
      if (signal?.aborted) onAbort()

      const launch = () => {
        if (termination) {
          finish(new GvaError(termination, 'mixing', 'mix cancelled before spawn'))
          return
        }
        try {
          child = spawnImpl(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
        } catch (error) {
          finish(new GvaError('SPAWN_FAILED', 'mixing', `could not start FFmpeg: ${error.message}`))
          return
        }
        if (child?.on) child.on('error', error => finish(new GvaError('SPAWN_FAILED', 'mixing', `FFmpeg process error: ${error.message}`)))
        if (!child?.pid) {
          finish(new GvaError('SPAWN_FAILED', 'mixing', 'FFmpeg process has no pid'))
          return
        }
        child.stdout?.on('data', () => {})
        child.stderr?.on('data', chunk => { stderrTail = (stderrTail + Buffer.from(chunk).toString('utf8')).slice(-4000) })
        child.on('close', (code, exitSignal) => {
          if (termination === 'TIMEOUT') {
            finish(new GvaError('TIMEOUT', 'mixing', `FFmpeg timed out after ${timeoutMs}ms`))
            return
          }
          if (termination === 'CANCELLED') {
            finish(new GvaError('CANCELLED', 'mixing', 'mix cancelled'))
            return
          }
          if (exitSignal) {
            finish(new GvaError('MIX_FAILED', 'mixing', `FFmpeg terminated by signal ${exitSignal}`))
            return
          }
          if (code !== 0) {
            finish(new GvaError('MIX_FAILED', 'mixing', `FFmpeg exited with code ${code}${stderrTail ? `: ${stderrTail.slice(-500)}` : ''}`))
            return
          }
          try {
            const stat = fs.lstatSync(tempOutput)
            if (!stat.isFile() || stat.size <= 44) throw new GvaError('OUTPUT_INVALID', 'mixing', 'mixed output is empty or invalid')
            const probe = probeAudioFile(tempOutput)
            if (probe.format !== 'wav' || probe.sampleRate !== 44100 || probe.channels !== 2) {
              throw new GvaError('OUTPUT_INVALID', 'mixing', 'mixed output format is not 44.1kHz stereo WAV')
            }
            const durationTolerance = Math.max(0.5, expected * 0.05)
            if (Math.abs(probe.duration - expected) > durationTolerance) {
              throw new GvaError('OUTPUT_DURATION_MISMATCH', 'mixing', `mixed duration ${probe.duration}s does not match expected ${expected}s`)
            }
            const peak = Math.pow(10, measureVolume(ffmpeg, tempOutput).maxDb / 20)
            if (!Number.isFinite(peak) || peak > maxPeakLinear) {
              throw new GvaError('CLIPPING', 'mixing', `mixed peak ${peak} exceeds ${maxPeakLinear}`)
            }
            try {
              fs.copyFileSync(tempOutput, output, fs.constants.COPYFILE_EXCL)
            } catch (error) {
              if (error.code === 'EEXIST') throw new GvaError('OUTPUT_EXISTS', 'mixing', 'output file appeared during mixing')
              throw error
            }
            finish(null, {
              path: output,
              duration: probe.duration,
              sampleRate: probe.sampleRate,
              channels: probe.channels,
              peak,
              vocalDuration: vocalInfo.duration,
              instrumentalDuration: instrumentalInfo.duration,
            })
          } catch (error) {
            finish(error)
          }
        })
        timer = setTimeout(() => terminate('TIMEOUT'), timeoutMs)
      }
      launch()
    })
  }

  return {
    mix,
    cancel,
    stop: cancel,
    isBusy: () => running,
  }
}
