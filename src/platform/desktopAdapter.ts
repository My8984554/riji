import type {
  BackupExportResult,
  BackupImportFileResult,
  FloatAction,
  PlatformAdapter,
  PlatformDbDoc,
  PlatformDbResult
} from '../types/riji'

const WEB_DB_KEY = 'riji_web_db_v1'
const WEB_LOCAL_PREFIX = 'riji_web_local_'

function readWebDb(): Record<string, PlatformDbDoc> {
  try {
    const raw = localStorage.getItem(WEB_DB_KEY)
    return raw ? (JSON.parse(raw) as Record<string, PlatformDbDoc>) : {}
  } catch {
    return {}
  }
}

function writeWebDb(map: Record<string, PlatformDbDoc>): void {
  try {
    localStorage.setItem(WEB_DB_KEY, JSON.stringify(map))
  } catch {}
}

function createWebFallbackAdapter(): PlatformAdapter {
  const enterListeners = new Set<(action: import('../types/riji').PluginEnterActionPayload) => void>()

  return {
    runtime: 'web',
    db: {
      get: (id) => {
        const map = readWebDb()
        return map[id] ? structuredClone(map[id]) : null
      },
      put: (doc) => {
        const map = readWebDb()
        const existing = map[doc._id]
        if (existing && doc._rev !== existing._rev) {
          return { id: doc._id, error: true, name: 'conflict', message: 'Document update conflict' }
        }
        const nextNum = existing ? Number(String(existing._rev || '0-').split('-')[0]) + 1 : 1
        const rev = `${nextNum}-${Math.random().toString(36).slice(2, 10)}`
        map[doc._id] = { ...structuredClone(doc), _rev: rev }
        writeWebDb(map)
        return { id: doc._id, rev, ok: true }
      },
      remove: (docOrId) => {
        const id = typeof docOrId === 'string' ? docOrId : docOrId?._id
        const map = readWebDb()
        if (!id || !map[id]) return { id: id || '', error: true, name: 'not_found' }
        delete map[id]
        writeWebDb(map)
        return { id, ok: true }
      },
      allDocs: (filter) => {
        const map = readWebDb()
        const values = Object.values(map)
        if (Array.isArray(filter)) {
          return filter.map((id) => map[id]).filter(Boolean).map((d) => structuredClone(d))
        }
        if (typeof filter === 'string') {
          return values.filter((d) => d._id.startsWith(filter)).map((d) => structuredClone(d))
        }
        return values.map((d) => structuredClone(d))
      },
      bulkDocs: (docs) => {
        const map = readWebDb()
        const results: PlatformDbResult[] = docs.map((doc) => {
          if (doc._deleted) {
            delete map[doc._id]
            return { id: doc._id, ok: true }
          }
          const existing = map[doc._id]
          const nextNum = existing ? Number(String(existing._rev || '0-').split('-')[0]) + 1 : 1
          const rev = `${nextNum}-${Math.random().toString(36).slice(2, 10)}`
          map[doc._id] = { ...structuredClone(doc), _rev: rev }
          return { id: doc._id, rev, ok: true }
        })
        writeWebDb(map)
        return results
      },
      onExternalChange: () => () => {}
    },
    localState: {
      read: (filename) => {
        try {
          const raw = localStorage.getItem(WEB_LOCAL_PREFIX + filename)
          return raw ? JSON.parse(raw) : null
        } catch {
          return null
        }
      },
      write: (filename, data) => {
        try {
          localStorage.setItem(WEB_LOCAL_PREFIX + filename, JSON.stringify(data))
          return true
        } catch {
          return false
        }
      }
    },
    notify: (body) => {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('日迹', { body })
        }
      } catch {}
    },
    float: {
      open: () => false,
      sync: () => {},
      sendAck: () => {},
      close: () => {},
      isOpen: () => false,
      onAction: (_cb: (action: FloatAction) => void) => () => {}
    },
    backup: {
      exportJson: (defaultName, content): BackupExportResult => {
        try {
          const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = defaultName
          a.click()
          URL.revokeObjectURL(url)
          return { canceled: false, filePath: defaultName }
        } catch (err) {
          return { canceled: false, error: err instanceof Error ? err.message : '导出失败' }
        }
      },
      importJson: (): BackupImportFileResult => ({
        canceled: true,
        error: '纯浏览器预览模式暂不支持原生文件选择器，请在 uTools 或桌面客户端中使用'
      })
    },
    window: {
      getMode: () => 'detach',
      onDetach: () => () => {},
      showMain: () => {},
      restoreSize: null,
      setSubInput: () => {},
      removeSubInput: () => {}
    },
    lifecycle: {
      onEnter: (cb) => {
        enterListeners.add(cb)
        setTimeout(() => cb({ code: 'calendar', type: 'text', payload: '日迹', from: 'main' }), 0)
        return () => {
          enterListeners.delete(cb)
        }
      },
      onOut: () => () => {},
      onMainPush: () => () => {}
    },
    theme: {
      isDark: () => window.matchMedia?.('(prefers-color-scheme: dark)').matches || false,
      onChange: (cb) => {
        const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
        if (!mq) return () => {}
        const handler = (e: MediaQueryListEvent) => cb(e.matches)
        mq.addEventListener('change', handler)
        return () => mq.removeEventListener('change', handler)
      }
    }
  }
}

export function createDesktopAdapter(): PlatformAdapter {
  if (typeof window === 'undefined') {
    return createWebFallbackAdapter()
  }
  const bridge = window.desktopBridge
  if (!bridge) {
    return createWebFallbackAdapter()
  }

  return {
    runtime: 'desktop',
    db: {
      get: (id) => bridge.dbGet(id),
      put: (doc) => bridge.dbPut(doc),
      remove: (docOrId) => bridge.dbRemove(docOrId),
      allDocs: (filter) => bridge.dbAllDocs(filter),
      bulkDocs: (docs) => bridge.dbBulkDocs(docs),
      onExternalChange: () => () => {}
    },
    localState: {
      read: (filename) => bridge.readLocalJson(filename),
      write: (filename, data) => bridge.writeLocalJson(filename, data)
    },
    notify: (body, routeCode) => {
      bridge.notify(body, routeCode)
    },
    float: {
      open: (snapshot) => bridge.openFloat(snapshot),
      sync: (snapshot) => bridge.syncFloat(snapshot),
      sendAck: (sessionId) => bridge.sendFloatAck(sessionId),
      close: () => bridge.closeFloat(),
      isOpen: () => bridge.isFloatOpen(),
      onAction: (cb) => bridge.onFloatAction(cb)
    },
    backup: {
      exportJson: (defaultName, content) => bridge.exportBackup(defaultName, content),
      importJson: () => bridge.importBackup()
    },
    window: {
      getMode: () => 'detach',
      onDetach: () => () => {},
      showMain: () => bridge.showMain(),
      restoreSize: () => bridge.restoreWindowSize(),
      setSubInput: () => {},
      removeSubInput: () => {}
    },
    lifecycle: {
      onEnter: (cb) => {
        const unsub = bridge.onRoute
          ? bridge.onRoute((code) => cb({ code, type: 'text', payload: '', from: 'main' }))
          : () => {}
        setTimeout(() => cb({ code: 'calendar', type: 'text', payload: '日迹', from: 'main' }), 0)
        return unsub
      },
      onOut: () => () => {},
      onMainPush: () => () => {}
    },
    theme: {
      isDark: () => window.matchMedia?.('(prefers-color-scheme: dark)').matches || false,
      onChange: (cb) => {
        const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
        if (!mq) return () => {}
        const handler = (e: MediaQueryListEvent) => cb(e.matches)
        mq.addEventListener('change', handler)
        return () => mq.removeEventListener('change', handler)
      }
    }
  }
}
