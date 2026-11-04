import path from 'node:path'
import { createHash } from 'node:crypto'
export const STATES = Object.freeze(['idle','planning','researching','implementing','testing','fixing','blocked','waiting_user','completed','cancelled'])
export const TERMINAL = ['completed','cancelled']
export const SOURCES = ['user','codex','system']
export const ARTIFACT_TYPES = ['plan','research_note','change_summary','problem','test_result','completion_summary']
export const TRANSITIONS = Object.freeze({
  idle: ['planning','cancelled'],
  planning: ['researching','implementing','blocked','waiting_user','cancelled'],
  researching: ['planning','implementing','blocked','waiting_user','cancelled'],
  implementing: ['researching','testing','blocked','waiting_user','cancelled'],
  testing: ['fixing','completed','blocked','waiting_user','cancelled'],
  fixing: ['implementing','testing','blocked','waiting_user','cancelled'],
  blocked: ['planning','researching','implementing','testing','fixing','waiting_user','cancelled'],
  waiting_user: ['planning','researching','implementing','testing','fixing','blocked','cancelled'],
  completed: [], cancelled: [],
})
export const EVENT_FIELDS = Object.freeze({
  input_attached: ['count'],
  task_started: ['summary','currentStep','nextStep'],
  phase_changed: ['status','currentStep','nextStep'],
  file_changed: ['path','kind','summary'],
  test_started: ['suite'],
  test_passed: ['suite','counts','summary','result'],
  test_failed: ['suite','counts','summary','result'],
  problem_detected: ['summary','nextStep'],
  waiting_user: ['problem','nextStep'], blocked: ['problem','nextStep'],
  task_completed: ['summary','testSummary','limitations'],
  task_cancelled: ['summary'],
})
export const fail = reason => { throw Object.assign(new Error(reason), { reason }) }
export const object = v => !!v && typeof v === 'object' && !Array.isArray(v)
export const safeId = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(v)
const sensitiveString = value => /sk-[a-zA-Z0-9]{16,}|Bearer\s+\S+|eyJ[\w-]+\.[\w-]+\.[\w-]+|(?:api[_ -]?key|token|cookie|password|secret)\s*[:=]\s*\S+|wxid_[a-zA-Z0-9]+/i.test(value)
export function keys(value, allowed) {
  if (!object(value) || Object.keys(value).some(k => !allowed.includes(k))) fail('invalid_workflow_payload')
}
/** Heuristic leak prevention, not a guarantee: producers must send curated summaries. */
export function text(value, max, required = false) {
  if (value === undefined && !required) return ''
  if (typeof value !== 'string' || Array.from(value).length > max || required && !value.trim() ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f]|```|[A-Za-z0-9+/]{100,}={0,2}/.test(value) ||
      sensitiveString(value)) fail('invalid_workflow_text')
  // Avoid accidental home/absolute path disclosures inside free-text summaries.
  return value.trim().replace(/[A-Za-z]:[\\/][^\s，。；]+|\\\\[^\s，。；]+|\/(?:Users|home|root)\/[^\s，。；]+/g, '[local path]')
}
export function relativeFile(value, root) {
  if (typeof value !== 'string' || value.length > 240 || path.isAbsolute(value) || /^(?:[A-Za-z]:|[\\/])|[\x00-\x1f]|[?#]|^[a-z]+:\/\//i.test(value)) fail('invalid_file_reference')
  let result = value.replace(/\\/g, '/')
  if (!result || result.length > 160 || /^(?:[A-Za-z]:|\/)|(?:^|\/)\.\.(?:\/|$)|(?:^|\/)(?:\.env[^/]*|node_modules|\.git|\.dsh)(?:\/|$)/.test(result)) fail('invalid_file_reference')
  result = path.posix.normalize(result)
  if (result === '.' || result.startsWith('../') || sensitiveString(result)) fail('invalid_file_reference')
  return result
}
export function parseEvent(value, root) {
  keys(value, ['version','id','taskId','type','source','payload'])
  if (value.version !== 1 || !safeId(value.id) || !safeId(value.taskId) || !SOURCES.includes(value.source) || !Object.hasOwn(EVENT_FIELDS,value.type)) fail('invalid_workflow_event')
  keys(value.payload, EVENT_FIELDS[value.type])
  const p = {}, raw = value.payload
  for (const key of Object.keys(raw)) {
    if(key==='count'){if(!Number.isSafeInteger(raw.count)||raw.count<1||raw.count>20)fail('invalid_workflow_payload');p.count=raw.count}
    else if (key === 'path') p.path = relativeFile(raw.path, root)
    else if (key === 'counts') {
      keys(raw.counts, ['passed','failed','total'])
      if (Object.keys(raw.counts).length !== 3 || !Object.values(raw.counts).every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000) || raw.counts.passed+raw.counts.failed > raw.counts.total) fail('invalid_test_counts')
      p.counts = {...raw.counts}
    } else p[key] = text(raw[key], ['summary','problem','testSummary','limitations'].includes(key) ? 500 : 160)
  }
  if(value.type==='input_attached'&&!p.count)fail('invalid_workflow_payload')
  if (value.type === 'phase_changed' && !['planning','researching','implementing','testing','fixing'].includes(p.status)) fail('invalid_workflow_phase')
  if (value.type === 'file_changed' && (!p.path || !['added','modified','deleted'].includes(p.kind))) fail('invalid_file_reference')
  if (['blocked','waiting_user'].includes(value.type) && (!p.problem || !p.nextStep)) fail('problem_and_next_step_required')
  if (value.type === 'task_completed' && !p.summary) fail('completion_summary_required')
  if (value.type === 'problem_detected' && (!p.summary || !p.nextStep)) fail('problem_and_next_step_required')
  if (['test_started','test_passed','test_failed'].includes(value.type) && !p.suite) fail('test_suite_required')
  if (['test_passed','test_failed'].includes(value.type)) {
    if (p.result !== undefined && !['passed','failed','partial'].includes(p.result)) fail('invalid_test_result')
    if (value.type === 'test_passed' && (p.counts?.failed > 0 || p.result === 'failed') || value.type === 'test_failed' && (p.counts?.failed === 0 || p.result === 'passed')) fail('invalid_test_result')
  }
  // The validated raw external ID remains request-scoped; only its full digest escapes.
  return { version:1, id:createHash('sha256').update(value.id,'utf8').digest('hex'), taskId:value.taskId, type:value.type, source:value.source, payload:p }
}
