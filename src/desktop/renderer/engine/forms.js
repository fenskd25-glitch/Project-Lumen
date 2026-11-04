/** Renderer-only appearance selection; consumes existing semantic task events. */
import { BASE } from '../config.js'
import { readLayout, saveLayout } from '../core/storage.js'

let config
let replaceModel
let mode
let current = null
let queue = Promise.resolve()
const tasks = new Set()
const MODES = ['daily', 'work', 'auto']

export function formState() {
  return { mode, current, tasks: [...tasks], labels: config ? Object.fromEntries(
    Object.entries(config.forms).map(([key, value]) => [key, value.label])) : {} }
}

function updateForm() {
  // Serialize asynchronous model replacement: destroy the old GPU resources before loading the next.
  queue = queue.then(async () => {
    const wanted = mode === 'auto' ? (tasks.size ? 'work' : 'daily') : mode
    if (wanted === current) return formState()
    const started = performance.now()
    await replaceModel(config.forms[wanted])
    current = wanted
    window.dispatchEvent(new CustomEvent('dshpet:form-changed', {
      detail: { ...formState(), loadMs: Math.round(performance.now() - started) },
    }))
    return formState()
  })
  return queue
}

export async function initializeForms(replace) {
  const response = await fetch(BASE + '/model/forms.json', { cache: 'no-cache' })
  if (!response.ok) throw Error('形态配置读取失败：' + response.status)
  config = await response.json()
  replaceModel = replace
  const saved = readLayout().formMode
  mode = MODES.includes(saved) ? saved : config.mode
  if (!MODES.includes(mode)) throw Error('未知形态模式：' + mode)
  return updateForm()
}

export function setFormMode(next) {
  if (!MODES.includes(next)) throw Error('未知形态模式：' + next)
  mode = next
  saveLayout({ formMode: mode })
  return updateForm()
}

export function handleFormEvent(event) {
  if (event.t !== 'sev' || !event.sessionId) return queue
  if (event.k === 'workflow' && event.runId) {
    const key = `${event.sessionId}:workflow:${event.runId}`
    if (event.phase === 'start') tasks.add(key)
    else if (event.phase === 'end') tasks.delete(key)
    else return queue
  } else if (event.k === 'goal' && event.goalId && event.phase) {
    const key = `${event.sessionId}:goal:${event.goalId}`
    if (event.phase === 'active') tasks.add(key)
    else tasks.delete(key)
  } else return queue
  return updateForm()
}
