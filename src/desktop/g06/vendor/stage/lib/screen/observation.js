export const EVENTS = Object.freeze(['long_stay', 'game_victory', 'game_defeat', 'rank_up', 'boss_defeat', 'task_complete', 'repeated_failure_candidate', 'repeated_failure', 'break_transition', 'generic_change', 'unknown'])
const SCENES = ['game','work','browser','study','media','chat','unknown']
export function parseObservation(value) {
  if (!value || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'confidence,eventType,evidence,salience,scene,sensitive,summary,version' ||
    value.version !== 1 || !SCENES.includes(value.scene) || !EVENTS.includes(value.eventType) || typeof value.sensitive !== 'boolean' ||
    ![value.confidence,value.salience].every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
    typeof value.summary !== 'string' || Array.from(value.summary).length > 160 || !Array.isArray(value.evidence) || value.evidence.length > 3 ||
    value.evidence.some(e => typeof e !== 'string' || Array.from(e).length > 80)) throw Error('invalid_observation')
  // Never retain sensitive screen prose, even for debugging.
  if (value.sensitive) return { ...value, scene: 'unknown', eventType: 'unknown', summary: '', evidence: [], salience: 0 }
  return { ...value, evidence: [...value.evidence] }
}
export function createStability({ now = Date.now } = {}) {
  let anchor = null, stableSince = 0, previousStableDuration = 0, lastMajorChangeAt = 0, similarity = 1, transition = false, offeredLong = false
  return {
    sample(fp, c) {
      if (typeof fp !== 'string' || !/^[a-f0-9]{1152}$/.test(fp)) throw Error('invalid_fingerprint')
      const bytes = Array.from({length:576}, (_,i)=>parseInt(fp.slice(i*2,i*2+2),16)), time = now()
      let difference = 0
      if (anchor) difference = bytes.reduce((s,n,i)=>s+Math.abs(n-anchor[i]),0)/(576*255)
      similarity = 1-difference
      if (!anchor || difference >= c.majorDifference) {
        previousStableDuration = anchor ? time-stableSince : 0
        transition = !!anchor && previousStableDuration >= c.priorStableMs
        anchor = bytes; stableSince = time; lastMajorChangeAt = time; offeredLong = false
      }
      if (transition && time-stableSince >= c.settleMs) { transition = false; return 'transition' }
      if (!offeredLong && time-stableSince >= c.longStayMs) { offeredLong = true; return 'long_stay' }
      return null
    },
    reset() { anchor=null; stableSince=0; transition=false; offeredLong=false },
    getState() { return { stableDuration: anchor ? Math.max(0,now()-stableSince) : 0, previousStableDuration, lastMajorChangeAt, similarity } },
  }
}
export function createEventDetector({ now = Date.now } = {}) {
  let events = []
  return {
    event(observation, candidate) {
      let o = parseObservation(observation)
      if (o.sensitive) return o
      // One screenshot is not evidence of a streak.
      if (['repeated_failure','repeated_failure_candidate'].includes(o.eventType)) o = {...o,eventType:'game_defeat'}
      if (candidate === 'long_stay' && ['unknown','generic_change'].includes(o.eventType) && ['work','study','browser','game'].includes(o.scene))
        o = {...o,eventType:'long_stay',salience:Math.max(.6,o.salience)}
      events = events.filter(e=>now()-e.at<1800000).slice(-7)
      if (o.eventType === 'game_defeat' && o.confidence >= .65) {
        if (events.filter(e=>e.type==='game_defeat').length>=2) o={...o,eventType:'repeated_failure',salience:Math.max(.8,o.salience)}
        events.push({type:'game_defeat',at:now()})
      }
      return o
    },
    reset() { events=[] },
  }
}
export function screenEventEnvelope(event,time=Date.now()) {
  return {version:1,source:'screen',type:event.eventType,timestamp:time,confidence:event.confidence,salience:event.salience,
    payload:{scene:event.scene,summary:event.sensitive?'':event.summary,attention:event.attention||'unknown'}}
}
export function suppression(event) {
  if (event.sensitive) return 'sensitive_screen'
  if (['generic_change','unknown'].includes(event.eventType)) return 'generic_change'
  if (event.confidence < .65) return 'low_confidence'
  if (event.salience < .55) return 'low_salience'
  return null
}
