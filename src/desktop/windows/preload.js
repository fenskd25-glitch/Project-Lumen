// 预加载脚本：给网页搭一座桥，让 Windows 版和 macOS 版**用同一套前端协议**。
//
// 关键点：前端 pet.js 里判断「我在不在桌面壳里」靠两个东西 ——
//   window.__DSHPET_SHELL__ 和 window.webkit.messageHandlers.dshpetshell.postMessage()
// 这俩是 macOS(WKWebView) 的原生接口。Electron 里没有，所以这里**照着原样补一个**，
// 于是前端一行都不用改，桌面壳里该有的行为（收起成小球、设置页多两项、打开 DSH）自动就有。
const { contextBridge, ipcRenderer, webUtils } = require('electron')

// Same receive-only bridge as the existing Next power observer.
const powerListeners = new Set()
let latestPower = null
const receivePower = (_event, value) => {
  if (!value || !['suspend','resume'].includes(value.type) || !Number.isSafeInteger(value.sequence) || value.sequence <= (latestPower?.sequence ?? 0) || !Number.isFinite(value.at)) return
  latestPower = { type: value.type, sequence: value.sequence, at: value.at }
  for (const listener of powerListeners) listener(latestPower)
}
ipcRenderer.on('dshpet-system-power', receivePower)
window.addEventListener('pagehide', () => { ipcRenderer.removeListener('dshpet-system-power', receivePower); powerListeners.clear() }, { once: true })
contextBridge.exposeInMainWorld('dshpetSystemPower', { subscribe(listener) {
  powerListeners.add(listener)
  if (latestPower) listener(latestPower)
  return () => powerListeners.delete(listener)
} })

// One-way system observations; no renderer method can submit a Windows event.
const activityListeners = new Set()
let latestActivity = null
const receiveActivity = (_event, value) => {
  if (value?.source !== 'windows' || !Number.isFinite(value.idleSeconds) || value.idleSeconds < 0) return
  latestActivity = { appScene: value.appScene, sceneChanged: value.sceneChanged === true, source: value.source, state: value.state, idleSeconds: value.idleSeconds, transition: value.transition, snapshot: value.snapshot === true, at: value.at }
  for (const listener of activityListeners) listener(latestActivity)
}
ipcRenderer.on('dshpet-user-activity', receiveActivity)
window.addEventListener('pagehide', () => { ipcRenderer.removeListener('dshpet-user-activity', receiveActivity); activityListeners.clear() }, { once: true })
contextBridge.exposeInMainWorld('dshpetUserActivity', {
  getState: () => latestActivity,
  subscribe(listener) {
    activityListeners.add(listener)
    return () => activityListeners.delete(listener)
  },
})

contextBridge.exposeInMainWorld('__DSHPET_SHELL__', true)
contextBridge.exposeInMainWorld('webkit', {
  messageHandlers: {
    dshpetshell: {
      postMessage: (msg) => ipcRenderer.send('shell-msg', String(msg)),
    },
  },
})
// 提示页用的桥（DSH 没起来时那张卡片上的两个按钮）
contextBridge.exposeInMainWorld('dshpetBridge', {
  install: () => ipcRenderer.send('install-plugin'),
  reload: () => ipcRenderer.send('reload'),
  speak: (text, voiceId) => ipcRenderer.invoke('voice-speak', text, voiceId),
  voices: () => ipcRenderer.invoke('voice-catalog'),
  importMusic: (file) => {
    const localPath = webUtils.getPathForFile(file)
    if (!localPath) return Promise.resolve({ status: 'failed', code: 'NEED_FILE_SELECTION' })
    return ipcRenderer.invoke('music-import', { path: localPath })
  },
  chooseMusic: () => ipcRenderer.invoke('music-import', { choose: true }),
  chooseSinging: () => ipcRenderer.invoke('singing-select'),
  choosePreparedAudio: () => ipcRenderer.invoke('prepared-audio-select'),
  sing: token => ipcRenderer.invoke('singing-start', token),
  stopSpeech: () => ipcRenderer.send('voice-stop'),
  captureScreen: () => ipcRenderer.invoke('screen-capture'),
  ballMove: (dx, dy) => ipcRenderer.send('ball-move', dx, dy),
  ballDrop: (moved) => ipcRenderer.send('ball-drop', moved),
})

// 角色在整屏透明画布中拖动；面板和输入框保留正常交互。
window.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style')
  style.textContent = '.dshp-root{transform:translateZ(0);will-change:transform;backface-visibility:hidden}.dshp-bubble,.dshp-composer{zoom:0.84375}'
  document.head.appendChild(style)
}, { once: true })
window.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  if (e.target.closest && e.target.closest('.dshp-panel,.dshp-menu,.dshp-hud,.dshp-bubble,.dshp-composer,.dshp-dock,.dshp-tab')) return
  if (e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId)
  ipcRenderer.send('pointer-hold', true)
}, true)
for (const type of ['pointerup', 'pointercancel', 'blur']) {
  window.addEventListener(type, () => ipcRenderer.send('pointer-hold', false), true)
}
