import { GvaError } from '../../renderer/ui/playback-errors.js'

const round3 = value => Math.round(value * 1000) / 1000

export function chooseSegment({ duration, structure, minSeconds = 6, maxSeconds = 15 } = {}) {
  if (!Number.isFinite(duration) || duration <= 0) throw new GvaError('SOURCE_INVALID', 'segmenting', 'source duration is invalid')
  if (duration < minSeconds) throw new GvaError('SOURCE_TOO_SHORT', 'segmenting', `source is shorter than ${minSeconds}s`)
  if (structure?.chorus && Number.isFinite(structure.chorus.start) && Number.isFinite(structure.chorus.end)) {
    const start = Math.max(0, Math.min(structure.chorus.start, duration - minSeconds))
    const end = Math.min(duration, structure.chorus.end)
    const length = Math.min(maxSeconds, end - start)
    if (length >= minSeconds) return { start: round3(start), duration: round3(length), reason: 'structure-chorus' }
  }
  const length = Math.min(maxSeconds, Math.max(minSeconds, Math.min(12, duration)))
  const start = Math.min(Math.max(0, duration * 0.25), duration - length)
  return { start: round3(start), duration: round3(length), reason: 'middle-window' }
}
