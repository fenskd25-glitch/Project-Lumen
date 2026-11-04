const path = require('node:path')

// Only the applications actually verified in P01-A2 are mapped here.
function classifyApplication(name, productName) {
  if (!name) return 'unknown'
  name = name.toLowerCase().replace(/\.exe$/, '')
  if (name === 'chatgpt' && productName === 'Codex') return 'coding'
  if (name === 'msedge') return 'browser'
  if (name === 'notepad') return 'document'
  return 'other'
}

function createWin32Api(ffi) {
  const user = ffi.load('user32.dll'), kernel = ffi.load('kernel32.dll'), version = ffi.load('version.dll')
  const foreground = user.func('void * __stdcall GetForegroundWindow()')
  const windowProcess = user.func('uint32_t __stdcall GetWindowThreadProcessId(void *window, _Out_ uint32_t *pid)')
  const open = kernel.func('void * __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)')
  const imageName = kernel.func('int __stdcall QueryFullProcessImageNameW(void *process, uint32_t flags, _Out_ void *buffer, _Inout_ uint32_t *length)')
  const close = kernel.func('int __stdcall CloseHandle(void *handle)')
  const versionSize = version.func('uint32_t __stdcall GetFileVersionInfoSizeW(str16 file, _Out_ uint32_t *unused)')
  const versionInfo = version.func('int __stdcall GetFileVersionInfoW(str16 file, uint32_t unused, uint32_t size, _Out_ void *buffer)')
  const queryVersion = version.func('int __stdcall VerQueryValueW(const void *buffer, str16 subBlock, _Out_ void **value, _Out_ uint32_t *length)')
  return {
    foregroundProcessId() { const pid = [0]; windowProcess(foreground(), pid); return pid[0] },
    processImageName(pid) {
      const process = open(0x1000, 0, pid)
      if (!process) return null
      try {
        const length = [32768], buffer = Buffer.alloc(length[0] * 2)
        return imageName(process, 0, buffer, length) ? buffer.toString('utf16le', 0, length[0] * 2) : null
      } finally { close(process) }
    },
    productName(file) {
      const size = versionSize(file, [0]); if (!size) return null
      const data = Buffer.alloc(size); if (!versionInfo(file, 0, size, data)) return null
      const translation = [null], length = [0]
      if (!queryVersion(data, '\\VarFileInfo\\Translation', translation, length) || length[0] < 4) return null
      const pair = [ffi.decode.uint16(translation[0]), ffi.decode.uint16(translation[0] + 2n)]
      const key = pair[0].toString(16).padStart(4, '0') + pair[1].toString(16).padStart(4, '0')
      const value = [null]
      if (!queryVersion(data, '\\StringFileInfo\\' + key + '\\ProductName', value, length) || !length[0]) return null
      return ffi.decode.string16(value[0], length[0]).replace(/\0+$/, '')
    },
  }
}

function createForegroundReader(native) {
  let previousPid = null, category = 'unknown'
  return () => {
    try {
      const pid = native.foregroundProcessId()
      if (pid === previousPid) return category
      previousPid = pid
      const image = pid ? native.processImageName(pid) : null
      const name = image ? path.win32.basename(image).toLowerCase() : null
      category = classifyApplication(name, name === 'chatgpt.exe' ? native.productName(image) : null)
    } catch { category = 'unknown' }
    return category
  }
}
module.exports = { classifyApplication, createWin32Api, createForegroundReader }
