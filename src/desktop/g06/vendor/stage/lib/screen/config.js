export const SCREEN_DEFAULTS = Object.freeze({ enabled: false, sampleMs: 5000, longStayMs: 1200000,
  priorStableMs: 30000, settleMs: 5000, minVisualIntervalMs: 60000, cooldownMs: 600000,
  sameEventMs: 1800000, longStayRepeatMs: 3600000, minimumSpeechMs: 120000, majorDifference: .15 })
export function screenConfig(config) {
  const c = { ...SCREEN_DEFAULTS, ...config?.screen }
  if (typeof c.enabled !== 'boolean' || !Object.keys(SCREEN_DEFAULTS).filter(k => k.endsWith('Ms')).every(k =>
    Number.isFinite(c[k]) && c[k] >= (k === 'sampleMs' ? 5000 : 1000) && c[k] <= 86400000) ||
    c.minVisualIntervalMs < 45000 || c.minimumSpeechMs < 120000 || !Number.isFinite(c.majorDifference) || c.majorDifference < .05 || c.majorDifference > .5)
    throw Error('screen_invalid_config')
  return c
}
