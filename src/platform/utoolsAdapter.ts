import { createId } from '../utils/date'
import type {
  BackupExportResult,
  BackupImportFileResult,
  FloatAction,
  FloatSnapshot,
  PlatformAdapter
} from '../types/riji'

const FLOAT_WIDTH = 256
const FLOAT_HEIGHT = 52
const FLOAT_EDGE_MARGIN = 18

interface FloatBounds {
  x: number
  y: number
}

export function createUtoolsAdapter(): PlatformAdapter {
  const utools = window.utools
  const services = window.services

  let floatWin: ReturnType<typeof utools.createBrowserWindow> | null = null
  let floatReady = false
  let pendingSnapshot: FloatSnapshot | null = null
  let currentFloatToken: string | null = null
  let lastSavedBounds: FloatBounds | null = null
  let lastBoundsSavedAt = 0

  function isFloatAlive(): boolean {
    try {
      return Boolean(floatWin && !floatWin.isDestroyed())
    } catch {
      floatWin = null
      floatReady = false
      return false
    }
  }

  function readFloatBounds(): FloatBounds | null {
    const saved = services?.readLocalJson?.('float-bounds.json')
    if (saved && typeof saved === 'object') {
      const { x, y } = saved as { x?: unknown; y?: unknown }
      if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
        return { x: Math.round(x), y: Math.round(y) }
      }
    }
    return null
  }

  function computeInitialFloatPosition(): FloatBounds {
    const fallback = (): FloatBounds => {
      try {
        const display =
          utools.getDisplayNearestPoint(utools.getCursorScreenPoint()) || utools.getPrimaryDisplay()
        const area = display?.workArea || { x: 0, y: 0, width: 1280, height: 800 }
        return {
          x: Math.round(area.x + area.width - FLOAT_WIDTH - FLOAT_EDGE_MARGIN),
          y: Math.round(area.y + FLOAT_EDGE_MARGIN)
        }
      } catch {
        return { x: 960, y: 36 }
      }
    }

    const saved = readFloatBounds()
    if (saved && isBoundsOnSomeDisplay(saved)) return saved
    return fallback()
  }

  function isBoundsOnSomeDisplay(bounds: FloatBounds): boolean {
    try {
      const displays = utools.getAllDisplays?.()
      if (!Array.isArray(displays) || displays.length === 0) return true
      return displays.some((display) => {
        const area = display?.workArea
        if (!area) return false
        return (
          bounds.x >= area.x &&
          bounds.y >= area.y &&
          bounds.x + FLOAT_WIDTH <= area.x + area.width &&
          bounds.y + FLOAT_HEIGHT <= area.y + area.height
        )
      })
    } catch {
      return true
    }
  }

  function saveCurrentFloatBounds(force = false): void {
    if (!isFloatAlive() || !floatWin) return
    try {
      const [rawX, rawY] = floatWin.getPosition()
      const x = Math.round(rawX)
      const y = Math.round(rawY)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return
      if (lastSavedBounds && lastSavedBounds.x === x && lastSavedBounds.y === y) return
      const now = Date.now()
      if (!force && now - lastBoundsSavedAt < 800) return
      lastSavedBounds = { x, y }
      lastBoundsSavedAt = now
      services?.writeLocalJson?.('float-bounds.json', { x, y })
    } catch {}
  }

  function openFloat(snapshot: FloatSnapshot): boolean {
    pendingSnapshot = snapshot
    if (isFloatAlive() && floatWin) {
      try {
        floatWin.show()
        floatWin.setAlwaysOnTop(true, 'screen-saver')
      } catch {}
      if (floatReady) {
        try {
          floatWin.webContents.send('riji:timer-state', snapshot)
        } catch {}
      }
      return true
    }

    const token = createId('flt')
    currentFloatToken = token
    services?.writeLocalJson?.('float-control.json', { floatToken: token, updatedAt: Date.now() })

    const pos = computeInitialFloatPosition()
    lastSavedBounds = { x: pos.x, y: pos.y }
    floatReady = false

    const win = utools.createBrowserWindow(
      'float.html',
      {
        show: false,
        title: '日迹 · 专注悬浮',
        x: pos.x,
        y: pos.y,
        width: FLOAT_WIDTH,
        height: FLOAT_HEIGHT,
        frame: false,
        transparent: true,
        resizable: false,
        movable: true,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        hasShadow: false,
        roundedCorners: true,
        webPreferences: {
          preload: 'float_preload.js'
        }
      },
      () => {
        floatReady = true
        try {
          win.setAlwaysOnTop(true, 'screen-saver')
        } catch {}
        try {
          win.show()
        } catch {}
        try {
          win.webContents.send('riji:init', {
            localDataDir: services?.getLocalDataDir?.() || '',
            floatToken: token,
            state: pendingSnapshot || snapshot
          })
        } catch {}
      }
    )

    floatWin = win
    return true
  }

  function syncFloat(snapshot: FloatSnapshot): void {
    pendingSnapshot = snapshot
    saveCurrentFloatBounds()
    if (!isFloatAlive() || !floatReady || !floatWin) return
    try {
      floatWin.webContents.send('riji:timer-state', snapshot)
    } catch {}
  }

  function sendAck(sessionId: string): void {
    if (!isFloatAlive() || !floatReady || !floatWin) return
    try {
      floatWin.webContents.send('riji:ack', { sessionId })
    } catch {}
  }

  function closeFloat(): void {
    if (!isFloatAlive() || !floatWin) return
    saveCurrentFloatBounds(true)
    try {
      floatWin.close()
    } catch {}
    floatWin = null
    floatReady = false
  }

  return {
    runtime: 'utools',
    db: {
      get: (id) => utools.db.get(id),
      put: (doc) => utools.db.put(doc),
      remove: (docOrId) => {
        if (typeof docOrId === 'string') return utools.db.remove(docOrId)
        return utools.db.remove({ ...docOrId })
      },
      allDocs: (filter) => {
        if (filter === undefined) return utools.db.allDocs()
        return typeof filter === 'string' ? utools.db.allDocs(filter) : utools.db.allDocs(filter)
      },
      bulkDocs: (docs) => utools.db.bulkDocs(docs),
      onExternalChange: (cb) => {
        utools.onDbPull((docs) => cb(docs))
        return () => {}
      }
    },
    localState: {
      read: (filename) => services?.readLocalJson?.(filename) ?? null,
      write: (filename, data) => services?.writeLocalJson?.(filename, data) ?? false
    },
    notify: (body, routeCode) => {
      if (routeCode) {
        utools.showNotification(body, routeCode)
      } else {
        utools.showNotification(body)
      }
    },
    float: {
      open: openFloat,
      sync: syncFloat,
      sendAck,
      close: closeFloat,
      isOpen: isFloatAlive,
      onAction: (cb: (action: FloatAction) => void) => {
        if (!services?.onFloatAction) return () => {}
        return services.onFloatAction((action) => {
          if (action?.type === 'close') {
            closeFloat()
            return
          }
          if (action?.type === 'open-main') {
            const winType = utools.getWindowType()
            if (winType === 'main') {
              utools.showMainWindow()
            } else {
              try {
                utools.redirect('日迹')
              } catch {}
            }
          }
          cb(action)
        })
      },
      getToken: () => currentFloatToken
    },
    backup: {
      exportJson: (defaultName: string, content: string): BackupExportResult =>
        services?.exportBackup(defaultName, content) ?? { canceled: true },
      importJson: (): BackupImportFileResult =>
        services?.importBackup() ?? { canceled: true }
    },
    window: {
      getMode: () => {
        const t = utools.getWindowType()
        return t === 'detach' ? 'detach' : 'main'
      },
      onDetach: (cb) => {
        utools.onPluginDetach(() => cb())
        return () => {}
      },
      showMain: () => {
        if (utools.getWindowType() === 'main') {
          utools.showMainWindow()
        }
      },
      restoreSize: null,
      setSubInput: (onChange, placeholder = '搜索待办 / 倒数日，或输入日期直达…', isFocus = false) => {
        utools.setSubInput(({ text }) => onChange(text), placeholder, isFocus)
      },
      removeSubInput: () => {
        utools.removeSubInput()
      }
    },
    lifecycle: {
      onEnter: (cb) => {
        utools.onPluginEnter((action) => cb(action))
        return () => {}
      },
      onOut: (cb) => {
        // Per custom-window.md: never close active custom float window in onPluginOut
        utools.onPluginOut((isKill) => cb(isKill))
        return () => {}
      },
      onMainPush: (cb, onSelect) => {
        if (typeof utools.onMainPush === 'function') {
          utools.onMainPush(
            (action) => cb(action),
            (action) => (onSelect ? onSelect(action) : true)
          )
        }
        return () => {}
      }
    },
    theme: {
      isDark: () => {
        const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
        return mq ? mq.matches : utools.isDarkColors()
      },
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
