import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { platform } from '../platform/index'
import * as db from '../services/db'
import { getDayDetailMeta, getNextLegalHoliday } from '../services/calendarEngine'
import { playGentleChime, setAmbientNoise } from '../services/sound'
import { registerRijiMcpTools, setMcpRefreshListener } from '../services/mcpTools'
import { parsePomodoroCommand, parseTimerCommand, parseTodoCommand } from '../utils/commandParser'
import { computeCountdownMeta, createId, formatDateKey, getMonthKey, getTodayKey } from '../utils/date'
import type {
  AddShortTimerInput,
  CountdownDay,
  CountdownDraft,
  FloatSnapshot,
  MainTab,
  MarkDraft,
  MarkItem,
  MarksByMonth,
  PendingRegexPomo,
  PluginEnterActionPayload,
  PomodoroMode,
  PomodoroRecord,
  PomodoroState,
  PomodorosByMonth,
  QuickTodoModalState,
  RijiSettings,
  RuntimeTimersFile,
  SettingsPatch,
  ShortTimerItem,
  StartPomodoroOverride,
  ToastItem,
  ToastType
} from '../types/riji'

export interface AppContextValue {
  activeTab: MainTab
  setActiveTab: Dispatch<SetStateAction<MainTab>>
  viewYear: number
  viewMonth: number
  setViewYearMonth: (y: number, m: number) => void
  selectedDateKey: string
  setSelectedDateKey: Dispatch<SetStateAction<string>>
  goToToday: () => void
  settings: RijiSettings
  updateSettings: (patch: SettingsPatch) => RijiSettings
  marksByMonth: MarksByMonth
  ensureMonthLoaded: (monthKey: string) => void
  loadAllMarks: () => void
  addOrUpdateMark: (dateKey: string, mark: MarkDraft) => void
  removeMark: (dateKey: string, markId: string) => void
  quickTodoState: QuickTodoModalState
  openQuickTodo: (dateKey?: string, editingMark?: MarkItem | null) => void
  closeQuickTodo: () => void
  postponeOverdueTodos: () => number
  quickCountdownDate: string | null
  openQuickCountdown: (dateKey: string) => void
  clearQuickCountdownDate: () => void
  startPomodoroForTodo: (title: string) => void
  lastFocusCompletedAt: number
  pomodorosByMonth: PomodorosByMonth
  countdowns: CountdownDay[]
  addOrUpdateCountdown: (item: CountdownDraft) => void
  removeCountdown: (id: string) => void
  togglePinCountdown: (id: string) => void
  pomodoro: PomodoroState
  startPomodoro: (override?: StartPomodoroOverride | null) => void
  pausePomodoro: () => void
  resetPomodoro: (customMin?: number | null) => void
  skipPomodoro: () => void
  setPomodoroMode: (mode: PomodoroMode) => void
  setPomodoroTag: (tag: string) => void
  pendingRegexPomo: PendingRegexPomo | null
  confirmReplacePomodoro: () => void
  dismissPendingRegexPomo: () => void
  shortTimers: ShortTimerItem[]
  addShortTimer: (input: AddShortTimerInput) => ShortTimerItem
  toggleShortTimer: (id: string) => void
  resetShortTimer: (id: string) => void
  removeShortTimer: (id: string) => void
  openFloatFor: (primaryKey?: string) => void
  handlePluginEnter: (action: PluginEnterActionPayload | null | undefined) => void
  toasts: ToastItem[]
  pushToast: (message: string, type?: ToastType) => void
  refreshAllData: () => void
}

const AppContext = createContext<AppContextValue | null>(null)

function createInitialPomodoro(settings: RijiSettings | null | undefined): PomodoroState {
  const focusMin = settings?.pomodoro?.focusMin || 25
  const durationMs = focusMin * 60 * 1000
  return {
    mode: 'focus',
    status: 'idle',
    durationMs,
    remainingMs: durationMs,
    endAt: null,
    tag: settings?.tags?.[0] || '深度工作',
    sessionId: null,
    startedAt: null
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const todayKey = getTodayKey()
  const [todayYear, todayMonth] = todayKey.split('-').map(Number)

  const [activeTab, setActiveTab] = useState<MainTab>('calendar')
  const [viewYear, setViewYear] = useState<number>(todayYear)
  const [viewMonth, setViewMonth] = useState<number>(todayMonth)
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey)

  const [settings, setSettings] = useState<RijiSettings>(() => db.getSettings())
  const [countdowns, setCountdowns] = useState<CountdownDay[]>(() => db.getCountdowns())
  const [marksByMonth, setMarksByMonth] = useState<MarksByMonth>(() => {
    const mk = getMonthKey(todayKey)
    return { [mk]: db.getMonthMarks(mk) }
  })
  const [pomodorosByMonth, setPomodorosByMonth] = useState<PomodorosByMonth>(() => {
    const mk = getMonthKey(todayKey)
    return { [mk]: db.getMonthPomodoros(mk) }
  })

  const [pomodoro, setPomodoro] = useState<PomodoroState>(() => createInitialPomodoro(db.getSettings()))
  const [shortTimers, setShortTimers] = useState<ShortTimerItem[]>([])
  const [pendingRegexPomo, setPendingRegexPomo] = useState<PendingRegexPomo | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [tickNow, setTickNow] = useState<number>(() => Date.now())
  const [lastFocusCompletedAt, setLastFocusCompletedAt] = useState<number>(0)
  const [quickTodoState, setQuickTodoState] = useState<QuickTodoModalState>({
    open: false,
    dateKey: todayKey,
    editingMark: null
  })
  const [quickCountdownDate, setQuickCountdownDate] = useState<string | null>(null)

  const settingsRef = useRef<RijiSettings>(settings)
  settingsRef.current = settings
  const pomodoroRef = useRef<PomodoroState>(pomodoro)
  pomodoroRef.current = pomodoro
  const shortTimersRef = useRef<ShortTimerItem[]>(shortTimers)
  shortTimersRef.current = shortTimers
  const settledSessionsRef = useRef<Set<string>>(new Set())
  const floatPrimaryKeyRef = useRef<string>('pomodoro')
  const regexAutoOpenRef = useRef(false)

  const pushToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = createId('toast')
    setToasts((prev) => [...prev.slice(-2), { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }, [])

  const ensureMonthLoaded = useCallback((monthKey: string) => {
    if (!monthKey) return
    setMarksByMonth((prev) => {
      if (prev[monthKey] !== undefined) return prev
      return { ...prev, [monthKey]: db.getMonthMarks(monthKey) }
    })
    setPomodorosByMonth((prev) => {
      if (prev[monthKey] !== undefined) return prev
      return { ...prev, [monthKey]: db.getMonthPomodoros(monthKey) }
    })
  }, [])

  const loadAllMarks = useCallback(() => {
    const allMap = db.getAllMarksMap()
    setMarksByMonth((prev) => ({ ...prev, ...allMap }))
  }, [])

  const openQuickTodo = useCallback(
    (dateKey?: string, editingMark: MarkItem | null = null) => {
      const target = dateKey || selectedDateKey || getTodayKey()
      ensureMonthLoaded(getMonthKey(target))
      setQuickTodoState({ open: true, dateKey: target, editingMark })
    },
    [ensureMonthLoaded, selectedDateKey]
  )

  const closeQuickTodo = useCallback(() => {
    setQuickTodoState((prev) => ({ ...prev, open: false, editingMark: null }))
  }, [])

  const postponeOverdueTodos = useCallback((): number => {
    const tk = getTodayKey()
    const allMap = db.getAllMarksMap()
    let count = 0
    for (const dayMap of Object.values(allMap)) {
      for (const [dateKey, items] of Object.entries(dayMap)) {
        if (dateKey >= tk) continue
        const overdue = (items || []).filter((m) => !m.done)
        for (const mark of overdue) {
          db.upsertMark(tk, { ...mark, done: false })
          db.deleteMark(dateKey, mark.id)
          count += 1
        }
      }
    }
    if (count > 0) {
      const nextMap = db.getAllMarksMap()
      setMarksByMonth((prev) => ({ ...prev, ...nextMap }))
    }
    return count
  }, [])

  const openQuickCountdown = useCallback((dateKey: string) => {
    setQuickCountdownDate(dateKey)
    setActiveTab('countdown')
  }, [])

  const clearQuickCountdownDate = useCallback(() => {
    setQuickCountdownDate(null)
  }, [])

  const refreshAllData = useCallback(() => {
    const nextSettings = db.getSettings()
    const nextCountdowns = db.getCountdowns()
    const allMarks = db.getAllMarksMap()
    setSettings(nextSettings)
    setCountdowns(nextCountdowns)
    setMarksByMonth((prev) => {
      const next: MarksByMonth = { ...allMarks }
      const keys = new Set([
        ...Object.keys(prev),
        getMonthKey(getTodayKey()),
        `${viewYear}-${String(viewMonth).padStart(2, '0')}`
      ])
      for (const mk of keys) {
        if (next[mk] === undefined) next[mk] = db.getMonthMarks(mk)
      }
      return next
    })
    setPomodorosByMonth((prev) => {
      const next: PomodorosByMonth = {}
      const keys = new Set([
        ...Object.keys(prev),
        getMonthKey(getTodayKey()),
        `${viewYear}-${String(viewMonth).padStart(2, '0')}`
      ])
      for (const mk of keys) next[mk] = db.getMonthPomodoros(mk)
      return next
    })
  }, [viewYear, viewMonth])

  // Register uTools MCP tools and refresh in-memory state when external AI mutates
  useEffect(() => {
    registerRijiMcpTools()
    setMcpRefreshListener(() => {
      refreshAllData()
      loadAllMarks()
    })
    return () => setMcpRefreshListener(null)
  }, [loadAllMarks, refreshAllData])

  const buildFloatSnapshot = useCallback(
    (pomoState: PomodoroState, timersState: ShortTimerItem[], primaryKey?: string): FloatSnapshot => ({
      primaryKey: primaryKey || floatPrimaryKeyRef.current,
      pomodoro: pomoState,
      shortTimers: timersState,
      soundEnabled: settingsRef.current?.pomodoro?.soundEnabled !== false,
      accentTheme: settingsRef.current?.accentTheme || 'blue'
    }),
    []
  )

  const persistRuntimeTimers = useCallback(
    (pomoState: PomodoroState, timersState: ShortTimerItem[]) => {
      platform.localState.write('runtime-timers.json', {
        pomodoro: pomoState,
        shortTimers: timersState,
        savedAt: Date.now()
      })
      platform.float.sync(buildFloatSnapshot(pomoState, timersState))
    },
    [buildFloatSnapshot]
  )

  const archiveFocusRecord = useCallback((record: PomodoroRecord) => {
    const res = db.archivePomodoro(record)
    if (res.inserted && res.monthKey) {
      const monthKey = res.monthKey
      setPomodorosByMonth((prev) => ({
        ...prev,
        [monthKey]: res.items
      }))
    }
    return res
  }, [])

  const getSuggestedNextBreakMode = useCallback((dateKey: string): PomodoroMode => {
    const mk = getMonthKey(dateKey)
    const dayRecords = db.getMonthPomodoros(mk)[dateKey] || []
    return dayRecords.length > 0 && dayRecords.length % 4 === 0 ? 'longBreak' : 'shortBreak'
  }, [])

  const settlePomodoroCompletion = useCallback(
    (
      pomoSnapshot: PomodoroState,
      completedAt: number,
      { silent = false }: { silent?: boolean } = {}
    ) => {
      const sid = pomoSnapshot.sessionId || createId('pomo')
      if (settledSessionsRef.current.has(sid)) return
      settledSessionsRef.current.add(sid)

      const curSettings = settingsRef.current
      const dateKey = formatDateKey(new Date(completedAt))
      let nextMode: PomodoroMode = 'focus'

      if (pomoSnapshot.mode === 'focus') {
        const durationMin = Math.max(1, Math.round((pomoSnapshot.durationMs || 1500000) / 60000))
        archiveFocusRecord({
          id: sid,
          dateKey,
          durationMin,
          tag: pomoSnapshot.tag || curSettings.tags?.[0] || '深度工作',
          startedAt: pomoSnapshot.startedAt || completedAt - pomoSnapshot.durationMs,
          completedAt
        })
        nextMode = getSuggestedNextBreakMode(dateKey)
        if (!silent) {
          setLastFocusCompletedAt(Date.now())
          if (curSettings.pomodoro.soundEnabled) playGentleChime()
          platform.notify(
            `番茄专注完成（${durationMin} 分钟 · ${pomoSnapshot.tag || '深度工作'}），已归档至日迹`,
            'pomodoro'
          )
          pushToast(`已完成 1 次专注（${durationMin} 分钟），热力图已更新`, 'success')
        }
      } else {
        nextMode = 'focus'
        if (!silent) {
          if (curSettings.pomodoro.soundEnabled) playGentleChime()
          platform.notify('休息时间结束，准备开启下一轮专注', 'pomodoro')
          pushToast('休息结束，随时开始下一轮专注', 'info')
        }
      }

      const nextMin =
        nextMode === 'focus'
          ? curSettings.pomodoro.focusMin
          : nextMode === 'shortBreak'
            ? curSettings.pomodoro.shortBreakMin
            : curSettings.pomodoro.longBreakMin
      const nextDurationMs = nextMin * 60 * 1000
      const nextPomo: PomodoroState = {
        mode: nextMode,
        status: 'idle',
        durationMs: nextDurationMs,
        remainingMs: nextDurationMs,
        endAt: null,
        tag: pomoSnapshot.tag || curSettings.tags?.[0] || '深度工作',
        sessionId: null,
        startedAt: null
      }
      setPomodoro(nextPomo)
      setPendingRegexPomo(null)
      persistRuntimeTimers(nextPomo, shortTimersRef.current)
    },
    [archiveFocusRecord, getSuggestedNextBreakMode, persistRuntimeTimers, pushToast]
  )

  // Boot reconciliation: drain pending-completions.json + restore runtime-timers.json
  useEffect(() => {
    let archivedOfflineCount = 0

    const pendingList = platform.localState.read('pending-completions.json')
    if (Array.isArray(pendingList) && pendingList.length > 0) {
      for (const rec of pendingList as PomodoroRecord[]) {
        const res = archiveFocusRecord(rec)
        if (res.inserted) archivedOfflineCount++
        if (rec?.id) settledSessionsRef.current.add(rec.id)
      }
      platform.localState.write('pending-completions.json', [])
    }

    const savedRuntime = platform.localState.read('runtime-timers.json') as RuntimeTimersFile | null
    const now = Date.now()
    if (savedRuntime && typeof savedRuntime === 'object') {
      if (savedRuntime.pomodoro) {
        const p = savedRuntime.pomodoro
        if (p.status === 'running' && p.endAt) {
          if (p.endAt <= now) {
            if (p.mode === 'focus' && p.sessionId) {
              const res = archiveFocusRecord({
                id: p.sessionId,
                dateKey: formatDateKey(new Date(p.endAt)),
                durationMin: Math.max(1, Math.round((p.durationMs || 1500000) / 60000)),
                tag: p.tag || '深度工作',
                startedAt: p.startedAt || p.endAt - p.durationMs,
                completedAt: p.endAt
              })
              if (res.inserted) archivedOfflineCount++
              settledSessionsRef.current.add(p.sessionId)
            }
            const fresh = createInitialPomodoro(settingsRef.current)
            setPomodoro(fresh)
          } else {
            setPomodoro({ ...p, remainingMs: Math.max(0, p.endAt - now) })
          }
        } else if (p.status === 'paused') {
          setPomodoro(p)
        }
      }

      if (Array.isArray(savedRuntime.shortTimers)) {
        const restored = savedRuntime.shortTimers.map((t): ShortTimerItem => {
          if (t.status === 'running' && t.endAt) {
            if (t.endAt <= now) {
              return { ...t, status: 'completed', remainingMs: 0, endAt: null }
            }
            return { ...t, remainingMs: Math.max(0, t.endAt - now) }
          }
          return t
        })
        setShortTimers(restored)
      }
    }

    if (archivedOfflineCount > 0) {
      pushToast(`已补录 ${archivedOfflineCount} 次离线完成的番茄专注`, 'success')
    }
  }, [archiveFocusRecord, pushToast])

  // Subscribe to multi-device uTools cloud sync updates
  useEffect(() => {
    return platform.db.onExternalChange((docs) => {
      if (!Array.isArray(docs) || docs.length === 0) return
      let touched = false
      for (const doc of docs) {
        if (!doc?._id) continue
        if (doc._id === db.DOC_IDS.settings) {
          setSettings(db.getSettings())
          touched = true
        } else if (doc._id === db.DOC_IDS.countdowns) {
          setCountdowns(db.getCountdowns())
          touched = true
        } else if (doc._id.startsWith(db.DOC_IDS.marksPrefix)) {
          const mk = doc._id.slice(db.DOC_IDS.marksPrefix.length)
          setMarksByMonth((prev) => ({ ...prev, [mk]: db.getMonthMarks(mk) }))
          touched = true
        } else if (doc._id.startsWith(db.DOC_IDS.pomodorosPrefix)) {
          const mk = doc._id.slice(db.DOC_IDS.pomodorosPrefix.length)
          setPomodorosByMonth((prev) => ({ ...prev, [mk]: db.getMonthPomodoros(mk) }))
          touched = true
        }
      }
      if (touched) {
        pushToast('已同步其他设备的最新日迹数据', 'info')
      }
    })
  }, [pushToast])

  const openFloatFor = useCallback(
    (primaryKey?: string) => {
      if (primaryKey) floatPrimaryKeyRef.current = primaryKey
      const snap = buildFloatSnapshot(pomodoroRef.current, shortTimersRef.current, floatPrimaryKeyRef.current)
      const opened = platform.float.open(snap)
      if (!opened && platform.runtime === 'web') {
        pushToast('纯浏览器预览模式不支持独立悬浮窗，请在 uTools 或桌面客户端中使用', 'info')
      }
    },
    [buildFloatSnapshot, pushToast]
  )

  // 仅在正则快捷指令直达且悬浮窗未展示时才自动弹出；已展示则静默同步
  const openFloatForRegex = useCallback(
    (pomoState: PomodoroState, timersState: ShortTimerItem[], primaryKey?: string) => {
      if (platform.runtime !== 'utools') return
      if (!settingsRef.current?.pomodoro?.autoFloat) return
      const snap = buildFloatSnapshot(pomoState, timersState, primaryKey)
      if (platform.float.isOpen()) {
        platform.float.sync(snap)
      } else {
        platform.float.open(snap)
      }
    },
    [buildFloatSnapshot]
  )

  // Pomodoro actions
  const startPomodoro = useCallback(
    (override: StartPomodoroOverride | null = null) => {
      const cur = pomodoroRef.current
      const now = Date.now()
      let nextPomo: PomodoroState

      if (override) {
        const mode: PomodoroMode = override.mode || 'focus'
        const durationMs = Math.max(1, Math.min(180, override.durationMin ?? 25)) * 60 * 1000
        nextPomo = {
          mode,
          status: 'running',
          durationMs,
          remainingMs: durationMs,
          endAt: now + durationMs,
          tag: override.tag || cur.tag || settingsRef.current.tags?.[0] || '深度工作',
          sessionId: createId('pomo'),
          startedAt: now
        }
      } else if (cur.status === 'paused' && cur.remainingMs > 0) {
        nextPomo = {
          ...cur,
          status: 'running',
          endAt: now + cur.remainingMs
        }
      } else {
        nextPomo = {
          ...cur,
          status: 'running',
          remainingMs: cur.durationMs,
          endAt: now + cur.durationMs,
          sessionId: createId('pomo'),
          startedAt: now
        }
      }

      floatPrimaryKeyRef.current = 'pomodoro'
      setPomodoro(nextPomo)
      persistRuntimeTimers(nextPomo, shortTimersRef.current)

      if (regexAutoOpenRef.current) {
        openFloatForRegex(nextPomo, shortTimersRef.current, 'pomodoro')
      }
    },
    [openFloatForRegex, persistRuntimeTimers]
  )

  const pausePomodoro = useCallback(() => {
    const cur = pomodoroRef.current
    if (cur.status !== 'running') return
    const rem = cur.endAt ? Math.max(0, cur.endAt - Date.now()) : cur.remainingMs
    const nextPomo: PomodoroState = { ...cur, status: 'paused', remainingMs: rem, endAt: null }
    setPomodoro(nextPomo)
    persistRuntimeTimers(nextPomo, shortTimersRef.current)
  }, [persistRuntimeTimers])

  const resetPomodoro = useCallback(
    (customMin: number | null = null) => {
      const cur = pomodoroRef.current
      const s = settingsRef.current.pomodoro
      const modeMin =
        customMin !== null
          ? Math.max(1, Math.min(180, Number(customMin) || 25))
          : cur.mode === 'focus'
            ? s.focusMin
            : cur.mode === 'shortBreak'
              ? s.shortBreakMin
              : s.longBreakMin
      const durationMs = modeMin * 60 * 1000
      const nextPomo: PomodoroState = {
        ...cur,
        status: 'idle',
        durationMs,
        remainingMs: durationMs,
        endAt: null,
        sessionId: null,
        startedAt: null
      }
      setPomodoro(nextPomo)
      setPendingRegexPomo(null)
      persistRuntimeTimers(nextPomo, shortTimersRef.current)
    },
    [persistRuntimeTimers]
  )

  const setPomodoroMode = useCallback(
    (mode: PomodoroMode) => {
      const s = settingsRef.current.pomodoro
      const modeMin = mode === 'focus' ? s.focusMin : mode === 'shortBreak' ? s.shortBreakMin : s.longBreakMin
      const durationMs = modeMin * 60 * 1000
      const nextPomo: PomodoroState = {
        ...pomodoroRef.current,
        mode,
        status: 'idle',
        durationMs,
        remainingMs: durationMs,
        endAt: null,
        sessionId: null,
        startedAt: null
      }
      setPomodoro(nextPomo)
      setPendingRegexPomo(null)
      persistRuntimeTimers(nextPomo, shortTimersRef.current)
    },
    [persistRuntimeTimers]
  )

  const skipPomodoro = useCallback(() => {
    const cur = pomodoroRef.current
    const nextMode: PomodoroMode = cur.mode === 'focus' ? getSuggestedNextBreakMode(getTodayKey()) : 'focus'
    setPomodoroMode(nextMode)
  }, [getSuggestedNextBreakMode, setPomodoroMode])

  const setPomodoroTag = useCallback(
    (tag: string) => {
      const nextPomo: PomodoroState = { ...pomodoroRef.current, tag }
      setPomodoro(nextPomo)
      persistRuntimeTimers(nextPomo, shortTimersRef.current)
    },
    [persistRuntimeTimers]
  )

  // Short timers actions
  const addShortTimer = useCallback(
    ({ durationSec, title, autoStart = true }: AddShortTimerInput): ShortTimerItem => {
      const safeSec = Math.max(1, Math.min(86400, Number(durationSec) || 300))
      const durationMs = safeSec * 1000
      const now = Date.now()
      const id = createId('tmr')
      const item: ShortTimerItem = {
        id,
        sessionId: createId('tsess'),
        title: (title || '').trim() || `${Math.round(safeSec / 60) || safeSec}${safeSec >= 60 ? '分钟' : '秒'}倒计时`,
        durationMs,
        remainingMs: durationMs,
        status: autoStart ? 'running' : 'paused',
        endAt: autoStart ? now + durationMs : null,
        createdAt: now
      }
      const nextTimers = [item, ...shortTimersRef.current]
      floatPrimaryKeyRef.current = id
      setShortTimers(nextTimers)
      persistRuntimeTimers(pomodoroRef.current, nextTimers)

      if (autoStart && regexAutoOpenRef.current) {
        openFloatForRegex(pomodoroRef.current, nextTimers, id)
      }
      return item
    },
    [openFloatForRegex, persistRuntimeTimers]
  )

  const toggleShortTimer = useCallback(
    (id: string) => {
      const now = Date.now()
      const nextTimers = shortTimersRef.current.map((t): ShortTimerItem => {
        if (t.id !== id) return t
        if (t.status === 'running') {
          const rem = t.endAt ? Math.max(0, t.endAt - now) : t.remainingMs
          return { ...t, status: 'paused', remainingMs: rem, endAt: null }
        }
        const rem = t.status === 'completed' || t.remainingMs <= 0 ? t.durationMs : t.remainingMs
        return {
          ...t,
          status: 'running',
          remainingMs: rem,
          endAt: now + rem,
          sessionId: t.status === 'completed' ? createId('tsess') : t.sessionId
        }
      })
      setShortTimers(nextTimers)
      persistRuntimeTimers(pomodoroRef.current, nextTimers)
    },
    [persistRuntimeTimers]
  )

  const resetShortTimer = useCallback(
    (id: string) => {
      const nextTimers = shortTimersRef.current.map((t): ShortTimerItem =>
        t.id === id
          ? { ...t, status: 'paused', remainingMs: t.durationMs, endAt: null, sessionId: createId('tsess') }
          : t
      )
      setShortTimers(nextTimers)
      persistRuntimeTimers(pomodoroRef.current, nextTimers)
    },
    [persistRuntimeTimers]
  )

  const removeShortTimer = useCallback(
    (id: string) => {
      const nextTimers = shortTimersRef.current.filter((t) => t.id !== id)
      setShortTimers(nextTimers)
      persistRuntimeTimers(pomodoroRef.current, nextTimers)
    },
    [persistRuntimeTimers]
  )

  // Central 250ms tick loop when any timer is active
  const hasRunning = pomodoro.status === 'running' || shortTimers.some((t) => t.status === 'running')

  useEffect(() => {
    if (!hasRunning) return
    const interval = setInterval(() => {
      const now = Date.now()
      setTickNow(now)

      const curPomo = pomodoroRef.current
      if (curPomo.status === 'running' && curPomo.endAt && curPomo.endAt <= now) {
        settlePomodoroCompletion(curPomo, curPomo.endAt)
      }

      const curTimers = shortTimersRef.current
      let changed = false
      const finishedTitles: string[] = []
      const nextTimers = curTimers.map((t): ShortTimerItem => {
        if (t.status === 'running' && t.endAt && t.endAt <= now) {
          changed = true
          if (!settledSessionsRef.current.has(t.sessionId)) {
            settledSessionsRef.current.add(t.sessionId)
            finishedTitles.push(t.title)
          }
          return { ...t, status: 'completed', remainingMs: 0, endAt: null }
        }
        return t
      })

      if (changed) {
        setShortTimers(nextTimers)
        persistRuntimeTimers(pomodoroRef.current, nextTimers)
        if (finishedTitles.length > 0) {
          if (settingsRef.current?.pomodoro?.soundEnabled) playGentleChime()
          finishedTitles.forEach((title) => {
            platform.notify(`倒计时结束：${title}`, 'timer')
            pushToast(`倒计时结束：${title}`, 'success')
          })
        }
      }
    }, 250)

    return () => clearInterval(interval)
  }, [hasRunning, persistRuntimeTimers, pushToast, settlePomodoroCompletion])

  // Subscribe to actions from mini floating capsule
  useEffect(() => {
    return platform.float.onAction((action) => {
      if (!action?.type) return
      if (action.type === 'toggle') {
        if (action.kind === 'pomodoro') {
          if (pomodoroRef.current.status === 'running') pausePomodoro()
          else startPomodoro()
        } else if (action.timerId) {
          toggleShortTimer(action.timerId)
        }
      } else if (action.type === 'reset') {
        if (action.kind === 'pomodoro') resetPomodoro()
        else if (action.timerId) resetShortTimer(action.timerId)
      } else if (action.type === 'open-main') {
        if (action.kind === 'pomodoro') setActiveTab('pomodoro')
        else if (action.kind === 'timer') {
          setActiveTab('timer')
        }
      } else if (action.type === 'completed') {
        const sessionId = action.sessionId ?? ''
        platform.float.sendAck(sessionId)
        if (action.kind === 'pomodoro') {
          settlePomodoroCompletion(
            {
              ...pomodoroRef.current,
              sessionId: action.sessionId ?? pomodoroRef.current.sessionId,
              mode: action.mode || pomodoroRef.current.mode,
              tag: action.tag || pomodoroRef.current.tag,
              durationMs: (action.durationMin || 25) * 60 * 1000,
              startedAt: action.startedAt ?? pomodoroRef.current.startedAt
            },
            action.completedAt || Date.now()
          )
        } else if (action.timerId) {
          const alreadySettled = settledSessionsRef.current.has(sessionId)
          settledSessionsRef.current.add(sessionId)
          const nextTimers = shortTimersRef.current.map((t): ShortTimerItem =>
            t.id === action.timerId ? { ...t, status: 'completed', remainingMs: 0, endAt: null } : t
          )
          setShortTimers(nextTimers)
          persistRuntimeTimers(pomodoroRef.current, nextTimers)
          if (!alreadySettled) {
            if (settingsRef.current?.pomodoro?.soundEnabled) playGentleChime()
            platform.notify(`倒计时结束：${action.label || '倒计时'}`, 'timer')
            pushToast(`倒计时结束：${action.label || '倒计时'}`, 'success')
          }
        }
      }
    })
  }, [
    pausePomodoro,
    persistRuntimeTimers,
    pushToast,
    resetPomodoro,
    resetShortTimer,
    settlePomodoroCompletion,
    startPomodoro,
    toggleShortTimer
  ])

  // 隐藏/切离主窗时悄然弹出迷你悬浮胶囊，保活运行中的番茄与倒计时
  useEffect(() => {
    return platform.lifecycle.onOut((isKill) => {
      if (isKill) return
      if (platform.runtime !== 'utools') return
      if (!settingsRef.current?.pomodoro?.autoFloat) return
      const curPomo = pomodoroRef.current
      const curTimers = shortTimersRef.current
      if (curPomo.status === 'running' || curTimers.some((t) => t.status === 'running')) {
        platform.float.open(buildFloatSnapshot(curPomo, curTimers))
      }
    })
  }, [buildFloatSnapshot])

  // Auto-sync Web Audio ambient noise with Pomodoro focus running state
  useEffect(() => {
    const shouldPlay =
      pomodoro.status === 'running' &&
      pomodoro.mode === 'focus' &&
      settings.ambientSound !== 'off'
    setAmbientNoise(shouldPlay ? settings.ambientSound : 'off')
    return () => {
      if (!shouldPlay) setAmbientNoise('off')
    }
  }, [pomodoro.status, pomodoro.mode, settings.ambientSound])

  useEffect(() => {
    return () => setAmbientNoise('off')
  }, [])

  // Register uTools onMainPush dynamic search-box preview
  useEffect(() => {
    return platform.lifecycle.onMainPush(
      () => {
        const tk = getTodayKey()
        const mk = getMonthKey(tk)
        const meta = getDayDetailMeta(tk, tk)
        const todayTodos = (db.getMonthMarks(mk)[tk] || []).filter((m) => !m.done)
        const todayPomos = db.getMonthPomodoros(mk)[tk] || []
        const holiday = getNextLegalHoliday(tk)
        const pinnedList = db
          .getCountdowns()
          .filter((c) => c.pinned)
          .map((c) => ({ c, m: computeCountdownMeta(c, tk) }))
          .sort((a, b) => a.m.daysLeft - b.m.daysLeft)

        const results = [
          {
            icon: 'logo.png',
            text: `📅 ${meta.shortSolarLabel} ${meta.weekdayLabel} · ${meta.lunarFullLabel} · 待办 ${todayTodos.length} · 番茄 ${todayPomos.length}`,
            title: '打开日迹万年历'
          },
          {
            icon: 'logo.png',
            text: `✅ 待办清单（今日剩余 ${todayTodos.length} 项）`,
            title: '进入待办清单'
          }
        ]

        if (holiday) {
          results.push({
            icon: 'logo.png',
            text: holiday.isOngoing
              ? `🎉 ${holiday.name}假期进行中`
              : `🏖️ 距下一个法定假期「${holiday.name}」还有 ${holiday.daysLeft} 天`,
            title: '查看倒数纪念日'
          })
        } else if (pinnedList.length > 0) {
          const top = pinnedList[0]
          results.push({
            icon: 'logo.png',
            text: `📌 ${top.c.title} · ${top.m.label}`,
            title: '查看倒数纪念日'
          })
        }

        results.push({
          icon: 'logo.png',
          text: `🍅 进入番茄专注（默认 ${settingsRef.current.pomodoro.focusMin} 分钟）`,
          title: '打开番茄专注'
        })
        return results
      },
      () => true
    )
  }, [])

  // uTools / desktop entry command routing
  const handlePluginEnter = useCallback(
    (action: PluginEnterActionPayload | null | undefined) => {
      if (!action?.code) return
      const optText = action.option?.text || ''
      if (action.code === 'calendar') {
        if (optText.startsWith('✅')) {
          setActiveTab('todo')
          loadAllMarks()
        } else if (optText.startsWith('🏖️') || optText.startsWith('🎉') || optText.startsWith('📌')) {
          setActiveTab('countdown')
        } else if (optText.startsWith('🍅')) {
          setActiveTab('pomodoro')
        } else {
          setActiveTab('calendar')
        }
        return
      }
      if (action.code === 'todo') {
        setActiveTab('todo')
        loadAllMarks()
        if (action.type === 'regex' && typeof action.payload === 'string') {
          const parsed = parseTodoCommand(action.payload)
          if (parsed) {
            const mk = getMonthKey(parsed.dateKey)
            const nextMonthItems = db.upsertMark(parsed.dateKey, {
              id: createId('mrk'),
              title: parsed.title,
              color: db.MARK_COLORS[3].hex,
              done: false
            })
            setMarksByMonth((prev) => ({ ...prev, [mk]: nextMonthItems }))
            setSelectedDateKey(parsed.dateKey)
            pushToast(`已添加待办（${parsed.dateKey}）：${parsed.title}`, 'success')
          }
        }
        return
      }
      if (action.code === 'countdown') {
        setActiveTab('countdown')
        return
      }
      if (action.code === 'pomodoro') {
        setActiveTab('pomodoro')
        if (action.type === 'regex' && typeof action.payload === 'string') {
          const parsed = parsePomodoroCommand(action.payload)
          if (parsed) {
            const cur = pomodoroRef.current
            if (cur.status === 'running' && cur.mode === 'focus') {
              setPendingRegexPomo({ ...parsed, raw: action.payload })
            } else {
              regexAutoOpenRef.current = true
              try {
                startPomodoro({ mode: 'focus', durationMin: parsed.durationMin, tag: parsed.tag })
              } finally {
                regexAutoOpenRef.current = false
              }
              pushToast(
                `已启动 ${parsed.durationMin} 分钟番茄专注${parsed.tag ? ` · ${parsed.tag}` : ''}`,
                'success'
              )
            }
          }
        }
        return
      }
      if (action.code === 'timer') {
        setActiveTab('timer')
        if (action.type === 'regex' && typeof action.payload === 'string') {
        const parsed = parseTimerCommand(action.payload)
        if (parsed) {
          regexAutoOpenRef.current = true
          try {
            addShortTimer({ durationSec: parsed.durationSec, title: parsed.title, autoStart: true })
          } finally {
            regexAutoOpenRef.current = false
          }
          pushToast(`已启动倒计时：${parsed.title}`, 'success')
        }
        }
      }
    },
    [addShortTimer, loadAllMarks, pushToast, startPomodoro]
  )

  const startPomodoroForTodo = useCallback(
    (title: string) => {
      const clean = title.trim().slice(0, 24) || '深度工作'
      setActiveTab('pomodoro')
      const cur = pomodoroRef.current
      if (cur.status === 'running' && cur.mode === 'focus') {
        setPendingRegexPomo({
          durationMin: settingsRef.current.pomodoro.focusMin,
          tag: clean,
          raw: `番茄 ${settingsRef.current.pomodoro.focusMin} ${clean}`
        })
        pushToast('当前已有专注进行中，可在顶部确认切换', 'info')
        return
      }
      startPomodoro({
        mode: 'focus',
        durationMin: settingsRef.current.pomodoro.focusMin,
        tag: clean
      })
      pushToast(`已为「${clean}」开启番茄专注`, 'success')
    },
    [pushToast, startPomodoro]
  )

  const confirmReplacePomodoro = useCallback(() => {
    if (!pendingRegexPomo) return
    startPomodoro({ mode: 'focus', durationMin: pendingRegexPomo.durationMin, tag: pendingRegexPomo.tag })
    pushToast(`已切换为 ${pendingRegexPomo.durationMin} 分钟番茄专注`, 'success')
    setPendingRegexPomo(null)
  }, [pendingRegexPomo, pushToast, startPomodoro])

  const dismissPendingRegexPomo = useCallback(() => {
    setPendingRegexPomo(null)
  }, [])

  // Settings, Marks & Countdowns mutations
  const updateSettings = useCallback(
    (patch: SettingsPatch): RijiSettings => {
      const saved = db.saveSettings(patch)
      setSettings(saved)
      const cur = pomodoroRef.current
      if (cur.status === 'idle') {
        const modeMin =
          cur.mode === 'focus'
            ? saved.pomodoro.focusMin
            : cur.mode === 'shortBreak'
              ? saved.pomodoro.shortBreakMin
              : saved.pomodoro.longBreakMin
        const durationMs = modeMin * 60 * 1000
        const updatedPomo: PomodoroState = { ...cur, durationMs, remainingMs: durationMs }
        setPomodoro(updatedPomo)
        persistRuntimeTimers(updatedPomo, shortTimersRef.current)
      } else {
        platform.float.sync(buildFloatSnapshot(cur, shortTimersRef.current))
      }
      return saved
    },
    [buildFloatSnapshot, persistRuntimeTimers]
  )

  const addOrUpdateMark = useCallback((dateKey: string, mark: MarkDraft) => {
    const mk = getMonthKey(dateKey)
    const nextMonthItems = db.upsertMark(dateKey, { ...mark, id: mark.id || createId('mrk') })
    setMarksByMonth((prev) => ({ ...prev, [mk]: nextMonthItems }))
  }, [])

  const removeMark = useCallback((dateKey: string, markId: string) => {
    const mk = getMonthKey(dateKey)
    const nextMonthItems = db.deleteMark(dateKey, markId)
    setMarksByMonth((prev) => ({ ...prev, [mk]: nextMonthItems }))
  }, [])

  const addOrUpdateCountdown = useCallback((item: CountdownDraft) => {
    const now = Date.now()
    const nextItem: CountdownDay = {
      ...item,
      id: item.id || createId('cd'),
      updatedAt: now,
      createdAt: item.createdAt || now
    }
    const existing = db.getCountdowns()
    const idx = existing.findIndex((x) => x.id === nextItem.id)
    const nextList = idx >= 0 ? existing.map((x) => (x.id === nextItem.id ? nextItem : x)) : [nextItem, ...existing]
    const saved = db.saveCountdowns(nextList)
    setCountdowns(saved)
  }, [])

  const removeCountdown = useCallback((id: string) => {
    const nextList = db.getCountdowns().filter((x) => x.id !== id)
    const saved = db.saveCountdowns(nextList)
    setCountdowns(saved)
  }, [])

  const togglePinCountdown = useCallback((id: string) => {
    const nextList = db
      .getCountdowns()
      .map((x) => (x.id === id ? { ...x, pinned: !x.pinned, updatedAt: Date.now() } : x))
    const saved = db.saveCountdowns(nextList)
    setCountdowns(saved)
  }, [])

  const setViewYearMonth = useCallback((y: number, m: number) => {
    setViewYear(y)
    setViewMonth(m)
  }, [])

  const goToToday = useCallback(() => {
    const tk = getTodayKey()
    const [y, m] = tk.split('-').map(Number)
    setViewYear(y)
    setViewMonth(m)
    setSelectedDateKey(tk)
  }, [])

  // Compute live remaining display values derived from tickNow
  const livePomodoro = useMemo<PomodoroState>(() => {
    if (pomodoro.status === 'running' && pomodoro.endAt) {
      return { ...pomodoro, remainingMs: Math.max(0, pomodoro.endAt - tickNow) }
    }
    return pomodoro
  }, [pomodoro, tickNow])

  const liveShortTimers = useMemo<ShortTimerItem[]>(() => {
    return shortTimers.map((t): ShortTimerItem => {
      if (t.status === 'running' && t.endAt) {
        return { ...t, remainingMs: Math.max(0, t.endAt - tickNow) }
      }
      return t
    })
  }, [shortTimers, tickNow])

  const value: AppContextValue = useMemo(
    () => ({
      activeTab,
      setActiveTab,
      viewYear,
      viewMonth,
      setViewYearMonth,
      selectedDateKey,
      setSelectedDateKey,
      goToToday,
      settings,
      updateSettings,
      marksByMonth,
      ensureMonthLoaded,
      loadAllMarks,
      addOrUpdateMark,
      removeMark,
      quickTodoState,
      openQuickTodo,
      closeQuickTodo,
      postponeOverdueTodos,
      quickCountdownDate,
      openQuickCountdown,
      clearQuickCountdownDate,
      startPomodoroForTodo,
      lastFocusCompletedAt,
      pomodorosByMonth,
      countdowns,
      addOrUpdateCountdown,
      removeCountdown,
      togglePinCountdown,
      pomodoro: livePomodoro,
      startPomodoro,
      pausePomodoro,
      resetPomodoro,
      skipPomodoro,
      setPomodoroMode,
      setPomodoroTag,
      pendingRegexPomo,
      confirmReplacePomodoro,
      dismissPendingRegexPomo,
      shortTimers: liveShortTimers,
      addShortTimer,
      toggleShortTimer,
      resetShortTimer,
      removeShortTimer,
      openFloatFor,
      handlePluginEnter,
      toasts,
      pushToast,
      refreshAllData
    }),
    [
      activeTab,
      viewYear,
      viewMonth,
      setViewYearMonth,
      selectedDateKey,
      goToToday,
      settings,
      updateSettings,
      marksByMonth,
      ensureMonthLoaded,
      loadAllMarks,
      addOrUpdateMark,
      removeMark,
      quickTodoState,
      openQuickTodo,
      closeQuickTodo,
      postponeOverdueTodos,
      quickCountdownDate,
      openQuickCountdown,
      clearQuickCountdownDate,
      startPomodoroForTodo,
      lastFocusCompletedAt,
      pomodorosByMonth,
      countdowns,
      addOrUpdateCountdown,
      removeCountdown,
      togglePinCountdown,
      livePomodoro,
      startPomodoro,
      pausePomodoro,
      resetPomodoro,
      skipPomodoro,
      setPomodoroMode,
      setPomodoroTag,
      pendingRegexPomo,
      confirmReplacePomodoro,
      dismissPendingRegexPomo,
      liveShortTimers,
      addShortTimer,
      toggleShortTimer,
      resetShortTimer,
      removeShortTimer,
      openFloatFor,
      handlePluginEnter,
      toasts,
      pushToast,
      refreshAllData
    ]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
