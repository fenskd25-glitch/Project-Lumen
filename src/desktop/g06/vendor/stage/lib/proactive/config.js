export const PROACTIVE_DEFAULTS = Object.freeze({ enabled: false, idleMinMinutes: 15, idleMaxMinutes: 30,
  quietHours: { start: '01:00', end: '07:00' }, dailyLimit: 3, maxUnanswered: 1, startupGraceMinutes: 5 })
export const PROACTIVE_SESSION = 'lumen_desktop_proactive'
export function proactiveConfig(config) {
  const c = { ...PROACTIVE_DEFAULTS, ...config?.proactive,
    quietHours: config?.proactive?.quietHours===null?null:{ ...PROACTIVE_DEFAULTS.quietHours, ...config?.proactive?.quietHours } }
  if (typeof c.enabled !== 'boolean' || !['idleMinMinutes', 'idleMaxMinutes', 'startupGraceMinutes'].every(k =>
    Number.isFinite(c[k]) && c[k] >= 0 && c[k] <= 1440) || c.idleMinMinutes <= 0 || c.idleMaxMinutes < c.idleMinMinutes ||
    ![c.dailyLimit, c.maxUnanswered].every(v => Number.isInteger(v) && v >= 1 && v <= 20) ||
    c.quietHours!==null&&![c.quietHours.start, c.quietHours.end].every(v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)))
    throw Error('proactive_invalid_config')
  return { ...c, dailyLimit: Math.min(3,c.dailyLimit) }
}
export function quietAt(time, quiet) {
  if(quiet===null)return false // No user schedule has been inferred.
  const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  const date = new Date(time), now = date.getHours() * 60 + date.getMinutes()
  const start = minutes(quiet.start), end = minutes(quiet.end)
  return start === end || (start < end ? now >= start && now < end : now >= start || now < end)
}
