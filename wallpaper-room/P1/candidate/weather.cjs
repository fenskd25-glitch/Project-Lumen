// A thin existing public weather API adapter; no location inference or separate service.
function createWeather({ readConfig, initial = { status: 'unconfigured' }, request = fetch, now = Date.now }) {
  let value = initial, nextAt = 0
  return {
    async refreshIfDue() {
      const config = readConfig()
      if (!config?.authorized || !config.city || !Number.isFinite(config.latitude) || !Number.isFinite(config.longitude)) return { ...value, status: value.fetched_at ? 'stale' : 'unconfigured', reason: 'city_configuration_missing' }
      if (now() < nextAt) return { ...value }
      nextAt = now() + 45 * 60000
      try {
        const url = new URL('https://api.open-meteo.com/v1/forecast')
        url.search = new URLSearchParams({ latitude: config.latitude, longitude: config.longitude, current: 'temperature_2m,weather_code,is_day', timezone: 'Asia/Shanghai' })
        const response = await request(url.href, { signal: AbortSignal.timeout(8000) })
        if (!response.ok) throw Error('weather_http_' + response.status)
        const data = (await response.json()).current
        if (!Number.isFinite(data?.weather_code) || !Number.isFinite(data.temperature_2m) || !data.time) throw Error('weather_payload_invalid')
        const code = data.weather_code
        const condition = code >= 71 && code <= 77 || code >= 85 && code <= 86 ? 'snow' : code >= 51 ? 'rain' : code >= 45 ? 'fog' : code >= 2 ? 'cloudy' : 'clear'
        value = { status: 'fresh', source: 'open-meteo', condition, code, outdoor_celsius: data.temperature_2m, is_day: data.is_day === 1, observed_at: data.time, fetched_at: now() }
      } catch (error) { value = { ...value, status: value.fetched_at ? 'stale' : 'unavailable', reason: error.message } }
      return { ...value }
    },
  }
}
module.exports = { createWeather }
