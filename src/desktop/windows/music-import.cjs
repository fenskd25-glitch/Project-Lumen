const path = require('node:path')
const os = require('node:os')
const { pathToFileURL } = require('node:url')

function installMusicImport({ ipcMain, dialog, getWindow, origin, createImporter, musicRoot = path.join(os.homedir(), 'Music'), indexPath = path.join(os.homedir(), 'lumen-Singing', 'gva', 'library.json') }) {
  let importer
  ipcMain.handle('music-import', async (event, input) => {
    const win = getWindow()
    try {
      if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw Error('INVALID_SENDER')
      const url = new URL(event.senderFrame.url)
      if (url.origin !== origin || !url.pathname.startsWith('/dsh-pet/')) throw Error('INVALID_ORIGIN')
      if (!importer) {
        const factory = createImporter || (await import(pathToFileURL(path.join(__dirname, '../audio/music-import.mjs')).href)).createMusicImporter
        importer = factory({ root: musicRoot, indexPath, confirm: async info => {
          const answer = await dialog.showMessageBox(win, { type: 'question', title: '登记本地音乐', message: `将「${info.title}」登记到本地音乐库？`, detail: `${info.path}\n${info.copyRequired ? `将复制一份到 ${info.destination}，原文件保持不变。` : '仅登记原文件引用，不复制。'}\n不移动、不删除、不上传，不授权翻唱处理。`, buttons: ['取消', info.copyRequired ? '复制并登记' : '登记'], defaultId: 0, cancelId: 0 })
          return answer.response === 1 && event.sender === getWindow()?.webContents && event.senderFrame === getWindow()?.webContents.mainFrame && new URL(event.senderFrame.url).origin === origin
        } })
      }
      let file
      if (input?.choose === true && Object.keys(input).length === 1) {
        const selected = await dialog.showOpenDialog(win, { title: '选择本地音乐', defaultPath: musicRoot, properties: ['openFile'], filters: [{ name: '音乐', extensions: ['mp3', 'flac', 'wav', 'ogg'] }] })
        if (selected.canceled) return { status: 'cancelled' }
        file = selected.filePaths[0]
      } else if (input && Object.keys(input).length === 1 && typeof input.path === 'string') file = input.path
      else throw Error('INVALID_INPUT')
      return await importer(file)
    } catch (error) {
      const codes = new Set(['INVALID_SENDER', 'INVALID_ORIGIN', 'INVALID_INPUT', 'PATH_OUTSIDE_LIBRARY', 'LINK_REFUSED', 'FILE_SIZE_OR_TYPE', 'FILE_CHANGED', 'UNSUPPORTED_AUDIO', 'UNSUPPORTED_OR_INVALID_AUDIO', 'IMPORT_BUSY', 'AMBIGUOUS_TITLE', 'CATALOG_DRIFT'])
      return { status: 'failed', code: codes.has(error.message) ? error.message : 'IMPORT_FAILED' }
    }
  })
}
module.exports = { installMusicImport }
