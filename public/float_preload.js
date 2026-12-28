const fs = require('node:fs')
const path = require('node:path')
const { ipcRenderer } = require('electron')

window.floatBridge = {
  onInit: (cb) => {
    ipcRenderer.on('riji:init', (_event, payload) => {
      if (typeof cb === 'function') cb(payload)
    })
  },

  onState: (cb) => {
    ipcRenderer.on('riji:timer-state', (_event, state) => {
      if (typeof cb === 'function') cb(state)
    })
  },

  onAck: (cb) => {
    ipcRenderer.on('riji:ack', (_event, payload) => {
      if (typeof cb === 'function') cb(payload)
    })
  },

  sendAction: (action) => {
    try {
      window.utools.sendToParent('riji:float-action', action)
    } catch {}
  },

  readFloatToken: (localDataDir) => {
    if (!localDataDir) return null
    try {
      const filePath = path.join(localDataDir, 'float-control.json')
      if (!fs.existsSync(filePath)) return null
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
      return parsed?.floatToken || null
    } catch {
      return null
    }
  },

  appendPendingCompletion: (localDataDir, record) => {
    if (!localDataDir || !record?.id) return false
    try {
      const filePath = path.join(localDataDir, 'pending-completions.json')
      let list = []
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
        if (Array.isArray(parsed)) list = parsed
      }
      if (!list.some((item) => item.id === record.id)) {
        list.push(record)
        fs.writeFileSync(filePath, JSON.stringify(list), 'utf-8')
      }
      return true
    } catch {
      return false
    }
  },

  reopenMain: () => {
    try {
      window.utools.redirect('日迹')
    } catch {}
  },

  notifyFallback: (body) => {
    try {
      if (window.utools && typeof window.utools.showNotification === 'function') {
        window.utools.showNotification(body)
        return
      }
    } catch {}
    try {
      if (typeof Notification !== 'undefined') {
        new Notification('日迹', { body })
      }
    } catch {}
  }
}
