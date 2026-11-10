const fs = require('node:fs')
const crypto = require('node:crypto')

// No inference or arbitrary path IPC. Caller obtains a path from the native picker.
function readPreparedAudio(filename) {
  const fd = fs.openSync(filename, 'r')
  let bytes
  try {
    const info = fs.fstatSync(fd)
    if (!info.isFile() || info.size < 44 || info.size > 8 * 1024 * 1024) throw Error('音频需为不超过8MB的WAV。')
    bytes = Buffer.alloc(info.size)
    let offset = 0
    while (offset < bytes.length) { const n = fs.readSync(fd, bytes, offset, bytes.length - offset, offset); if (!n) throw Error('音频读取不完整。'); offset += n }
    if (fs.fstatSync(fd).mtimeMs !== info.mtimeMs || fs.fstatSync(fd).size !== info.size) throw Error('音频读取期间发生变化。')
  } finally { fs.closeSync(fd) }
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') throw Error('请选择WAV音频。')
  let format, dataBytes = 0
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = bytes.readUInt32LE(offset + 4), name = bytes.toString('ascii', offset, offset + 4), start = offset + 8
    if (start + size > bytes.length) throw Error('音频块不完整。')
    if (name === 'fmt ' && size >= 16) format = { encoding: bytes.readUInt16LE(start), channels: bytes.readUInt16LE(start + 2), sampleRate: bytes.readUInt32LE(start + 4), byteRate: bytes.readUInt32LE(start + 8), block: bytes.readUInt16LE(start + 12), bits: bytes.readUInt16LE(start + 14) }
    if (name === 'data') dataBytes += size
    offset = start + size + (size % 2)
  }
  if (!format || ![1, 3].includes(format.encoding) || ![1, 2].includes(format.channels) || ![16, 24, 32].includes(format.bits) || format.block !== format.channels * format.bits / 8 || format.byteRate !== format.sampleRate * format.block || format.sampleRate < 8000 || format.sampleRate > 192000 || !dataBytes || dataBytes % format.block) throw Error('不支持的WAV格式。')
  const duration = dataBytes / format.byteRate
  if (duration > 60) throw Error('成品试听暂限60秒以内。')
  return { audioBase64: bytes.toString('base64'), mimeType: 'audio/wav', duration, channels: format.channels, sampleRate: format.sampleRate, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }
}
module.exports = { readPreparedAudio }
