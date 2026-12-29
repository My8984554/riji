const fs = require('node:fs')
const path = require('node:path')
const { ipcRenderer } = require('electron')

const ALLOWED_LOCAL_FILES = new Set([
  'runtime-timers.json',
  'pending-completions.json',
  'float-control.json',
  'float-bounds.json'
])

function resolveLocalFile(filename) {
  if (!ALLOWED_LOCAL_FILES.has(filename)) {
    throw new Error(`Disallowed local filename: ${filename}`)
  }
  const dir = window.utools.getPluginLocalDataPath()
  return path.join(dir, filename)
}

window.services = {
  getLocalDataDir: () => {
    return window.utools.getPluginLocalDataPath()
  },

  readLocalJson: (filename) => {
    try {
      const filePath = resolveLocalFile(filename)
      if (!fs.existsSync(filePath)) return null
      const raw = fs.readFileSync(filePath, 'utf-8')
      return JSON.parse(raw)
    } catch {
      return null
    }
  },

  writeLocalJson: (filename, data) => {
    try {
      const filePath = resolveLocalFile(filename)
      fs.writeFileSync(filePath, JSON.stringify(data), 'utf-8')
      return true
    } catch {
      return false
    }
  },

  exportBackup: (defaultName, content) => {
    try {
      const downloadsDir = window.utools.getPath('downloads')
      const savePath = window.utools.showSaveDialog({
        title: '导出日迹备份',
        defaultPath: path.join(downloadsDir, defaultName),
        buttonLabel: '导出',
        filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
      })
      if (!savePath) return { canceled: true }
      fs.writeFileSync(savePath, content, 'utf-8')
      window.utools.shellShowItemInFolder(savePath)
      return { canceled: false, filePath: savePath }
    } catch (err) {
      return { canceled: false, error: err?.message || '导出失败' }
    }
  },

  importBackup: () => {
    try {
      const files = window.utools.showOpenDialog({
        title: '选择日迹备份文件',
        buttonLabel: '导入',
        filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
        properties: ['openFile']
      })
      if (!files || !files.length) return { canceled: true }
      const filePath = files[0]
      const stat = fs.statSync(filePath)
      if (!stat.isFile()) {
        return { canceled: false, error: '所选路径不是有效文件' }
      }
      if (stat.size > 10 * 1024 * 1024) {
        return { canceled: false, error: '备份文件超过 10MB 上限，请确认文件是否正确' }
      }
      const content = fs.readFileSync(filePath, 'utf-8')
      return { canceled: false, content, filePath }
    } catch (err) {
      return { canceled: false, error: err?.message || '读取备份文件失败' }
    }
  },

  onFloatAction: (callback) => {
    const handler = (_event, action) => {
      if (typeof callback === 'function') callback(action)
    }
    ipcRenderer.on('riji:float-action', handler)
    return () => {
      ipcRenderer.removeListener('riji:float-action', handler)
    }
  }
}
