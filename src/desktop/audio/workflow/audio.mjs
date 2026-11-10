import fs from 'node:fs'
import path from 'node:path'
import { GvaError } from '../../renderer/ui/playback-errors.js'

export function writeTinyWav(file, seconds = 0.2, sampleRate = 44100, channels = 1) {
  const frames = Math.max(1, Math.round(seconds * sampleRate))
  const bytesPerSample = 2
  const dataSize = frames * channels * bytesPerSample
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(channels, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * channels * bytesPerSample, 28)
  buffer.writeUInt16LE(channels * bytesPerSample, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataSize, 40)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, buffer)
  return file
}

export function assertWav(file, stage = 'audio') {
  let stat
  try {
    stat = fs.statSync(file)
  } catch {
    throw new GvaError('AUDIO_INVALID', stage, `audio file missing: ${file}`)
  }
  if (!stat.isFile() || stat.size <= 44) throw new GvaError('AUDIO_INVALID', stage, `audio file is empty or invalid: ${file}`)
  const header = Buffer.alloc(12)
  const fd = fs.openSync(file, 'r')
  try {
    fs.readSync(fd, header, 0, 12, 0)
  } finally {
    fs.closeSync(fd)
  }
  if (header.toString('ascii', 0, 4) !== 'RIFF' || header.toString('ascii', 8, 12) !== 'WAVE') {
    throw new GvaError('AUDIO_INVALID', stage, `not a WAV file: ${file}`)
  }
  return stat.size
}
