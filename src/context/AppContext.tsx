import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { platform } from '../platform/index'
import * as db from '../services/db'
import { playGentleChime } from '../services/sound'
import { parsePomodoroCommand, parseTimerCommand } from '../utils/commandParser'
import { createId, formatDateKey, getMonthKey, getTodayKey } from '../utils/date'
import type {
  AddShortTimerInput,
  CountdownDay,
  CountdownDraft,
  CountdownSubTab,
  FloatSnapshot,
  MainTab,
  MarkDraft,
  MarksByMonth,
  PendingRegexPomo,
  PluginEnterActionPayload,
  PomodoroMode,
  PomodoroRecord,
  PomodoroState,
  PomodorosByMonth,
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
  countdownSubTab: CountdownSubTab
  setCountdownSubTab: Dispatch<SetStateAction<CountdownSubTab>>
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
  addOrUpdateMark: (dateKey: string, mark: MarkDraft) => void
  removeMark: (dateKey: string, markId: string) => void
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
  const [countdownSubTab, setCountdownSubTab] = useState<CountdownSubTab>('short')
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

  const settingsRef = useRef<RijiSettings>(settings)
  settingsRef.current = settings
  const pomodoroRef = useRef<PomodoroState>(pomodoro)
  pomodoroRef.current = pomodoro
  const shortTimersRef = useRef<ShortTimerItem[]>(shortTimers)
  shortTimersRef.current = shortTimers
  const settledSessionsRef = useRef<Set<string>>(new Set())
  const floatPrimaryKeyRef = useRef<string>('pomodoro')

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

  const refreshAllData = useCallback(() => {
    const nextSettings = db.getSettings()
    const nextCountdowns = db.getCountdowns()
    setSettings(nextSettings)
    setCountdowns(nextCountdowns)
    setMarksByMonth((prev) => {
      const next: MarksByMonth = {}
      const keys = new Set([
        ...Object.keys(prev),
        getMonthKey(getTodayKey()),
        `${viewYear}-${String(viewMonth).padStart(2, '0')}`
      ])
      for (const mk of keys) next[mk] = db.getMonthMarks(mk)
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

  const buildFloatSnapshot = useCallback(
    (pomoState: PomodoroState, timersState: ShortTimerItem[], primaryKey?: string): FloatSnapshot => ({
      primaryKey: primaryKey || floatPrimaryKeyRef.current,
      pomodoro: pomoState,
      shortTimers: timersState,
      soundEnabled: settingsRef.current?.pomodoro?.soundEnabled !== false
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

      if (platform.runtime === 'utools' && settingsRef.current?.pomodoro?.autoFloat) {
        platform.float.open(buildFloatSnapshot(nextPomo, shortTimersRef.current, 'pomodoro'))
      }
    },
    [buildFloatSnapshot, persistRuntimeTimers]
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

      if (autoStart && platform.runtime === 'utools' && settingsRef.current?.pomodoro?.autoFloat) {
        platform.float.open(buildFloatSnapshot(pomodoroRef.current, nextTimers, id))
      }
      return item
    },
    [buildFloatSnapshot, persistRuntimeTimers]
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
          setActiveTab('countdown')
          setCountdownSubTab('short')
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

  // uTools / desktop entry command routing
  const handlePluginEnter = useCallback(
    (action: PluginEnterActionPayload | null | undefined) => {
      if (!action?.code) return
      if (action.code === 'calendar') {
        setActiveTab('calendar')
        return
      }
      if (action.code === 'countdown') {
        setActiveTab('countdown')
        setCountdownSubTab('long')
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
              startPomodoro({ mode: 'focus', durationMin: parsed.durationMin, tag: parsed.tag })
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
        setActiveTab('countdown')
        setCountdownSubTab('short')
        if (action.type === 'regex' && typeof action.payload === 'string') {
          const parsed = parseTimerCommand(action.payload)
          if (parsed) {
            addShortTimer({ durationSec: parsed.durationSec, title: parsed.title, autoStart: true })
            pushToast(`已启动倒计时：${parsed.title}`, 'success')
          }
        }
      }
    },
    [addShortTimer, pushToast, startPomodoro]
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
      countdownSubTab,
      setCountdownSubTab,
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
      addOrUpdateMark,
      removeMark,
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
      countdownSubTab,
      viewYear,
      viewMonth,
      setViewYearMonth,
      selectedDateKey,
      goToToday,
      settings,
      updateSettings,
      marksByMonth,
      ensureMonthLoaded,
      addOrUpdateMark,
      removeMark,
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
