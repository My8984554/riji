import { useEffect, useMemo, useRef, useState } from 'react'
import { AppProvider, useApp } from './context/AppContext'
import { platform } from './platform/index'
import SideRail from './components/SideRail'
import CompactDetachBar from './components/CompactDetachBar'
import SettingsModal from './components/SettingsModal'
import QuickTodoModal from './components/QuickTodoModal'
import TodoView from './components/TodoView'
import CalendarView from './components/CalendarView'
import PomodoroView from './components/PomodoroView'
import TimerView from './components/TimerView'
import CountdownView from './components/CountdownView'
import { computeCountdownMeta } from './utils/date'
import type { AccentTheme, CountdownDay, MarkItem, ToastType } from './types/riji'

// 首帧渲染前同步主题，避免深色系统下闪白
document.documentElement.dataset.theme = platform.theme.isDark() ? 'dark' : 'light'

const TOAST_STYLE: Record<ToastType, string> = {
  info: 'border-line bg-elevated text-ink',
  success: 'border-success/35 text-success',
  error: 'border-danger/40 text-danger',
  warning: 'border-warning-line text-warning'
}

function isCompactViewport(): boolean {
  if (platform.window.getMode() !== 'detach') return false
  return window.innerWidth <= 420 || window.innerHeight <= 170
}

interface SubDateMatch {
  year: number
  month: number
  day: number
  dateKey: string
}

/** 解析子输入框中的日期：YYYY-MM-DD / YYYY/M/D / M月D日 / M-D（缺省年份取今年） */
function parseSubQueryDate(raw: string): SubDateMatch | null {
  const text = raw.trim()
  if (!text) return null
  const now = new Date()
  let year: number
  let month: number
  let day: number
  let match: RegExpMatchArray | null

  if ((match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/))) {
    year = Number(match[1])
    month = Number(match[2])
    day = Number(match[3])
  } else if ((match = text.match(/^(\d{1,2})月(\d{1,2})日?$/))) {
    year = now.getFullYear()
    month = Number(match[1])
    day = Number(match[2])
  } else if ((match = text.match(/^(\d{1,2})-(\d{1,2})$/))) {
    year = now.getFullYear()
    month = Number(match[1])
    day = Number(match[2])
  } else {
    return null
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const dt = new Date(year, month - 1, day)
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return { year, month, day, dateKey: `${year}-${pad(month)}-${pad(day)}` }
}

function formatSearchDatePill(dateKey: string): string {
  const parts = dateKey.split('-')
  if (parts.length !== 3) return dateKey
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`
}

function AppShell() {
  const {
    activeTab,
    setActiveTab,
    toasts,
    handlePluginEnter,
    settings,
    marksByMonth,
    loadAllMarks,
    countdowns,
    setViewYearMonth,
    setSelectedDateKey,
    openQuickTodo
  } = useApp()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [compact, setCompact] = useState<boolean>(() => isCompactViewport())
  const [subQuery, setSubQuery] = useState('')
  const subMarksLoadedRef = useRef(false)
  const subQueryTrimmed = subQuery.trim()

  useEffect(() => {
    const applyTheme = (isDark: boolean) => {
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
    }
    applyTheme(platform.theme.isDark())
    return platform.theme.onChange(applyTheme)
  }, [])

  // 主题强调色：实时写入 data-accent，驱动 4 套换肤令牌
  useEffect(() => {
    document.documentElement.dataset.accent = settings.accentTheme || 'blue'
  }, [settings.accentTheme])

  useEffect(() => {
    return platform.lifecycle.onEnter((action) => handlePluginEnter(action))
  }, [handlePluginEnter])

  useEffect(() => {
    const update = () => setCompact(isCompactViewport())
    update()
    const unsubDetach = platform.window.onDetach(update)
    window.addEventListener('resize', update)
    return () => {
      unsubDetach()
      window.removeEventListener('resize', update)
    }
  }, [])

  // uTools 原生顶部子输入框：零界面占位全局快搜（仅 uTools 运行时且非 compact 视图）
  useEffect(() => {
    if (platform.runtime !== 'utools' || compact) return
    platform.window.setSubInput(
      (text) => setSubQuery(text),
      '搜待办 / 倒数日，或输入 2027-05-01 / 5月1日 跳日期…',
      false
    )
    return () => {
      platform.window.removeSubInput()
    }
  }, [compact])

  // 子输入框首次出现关键词时，一次性载入全部跨月待办数据
  useEffect(() => {
    if (!subQueryTrimmed) {
      subMarksLoadedRef.current = false
      return
    }
    if (subMarksLoadedRef.current) return
    subMarksLoadedRef.current = true
    loadAllMarks()
  }, [subQueryTrimmed, loadAllMarks])

  const subDate = useMemo(() => parseSubQueryDate(subQueryTrimmed), [subQueryTrimmed])

  const subTodoMatches = useMemo(() => {
    const q = subQueryTrimmed.toLowerCase()
    if (!q) return [] as Array<{ dateKey: string; mark: MarkItem }>
    const matched: Array<{ dateKey: string; mark: MarkItem }> = []
    Object.values(marksByMonth).forEach((dayMap) => {
      Object.entries(dayMap || {}).forEach(([dateKey, list]) => {
        ;(list || []).forEach((mark) => {
          const haystack = `${mark.title || ''}\n${mark.note || ''}`.toLowerCase()
          if (haystack.includes(q)) matched.push({ dateKey, mark })
        })
      })
    })
    matched.sort((a, b) => {
      if (Boolean(a.mark.done) !== Boolean(b.mark.done)) return a.mark.done ? 1 : -1
      return b.dateKey.localeCompare(a.dateKey)
    })
    return matched.slice(0, 6)
  }, [subQueryTrimmed, marksByMonth])

  const subCountdownMatches = useMemo(() => {
    const q = subQueryTrimmed.toLowerCase()
    if (!q) return [] as Array<{ item: CountdownDay; meta: ReturnType<typeof computeCountdownMeta> }>
    return countdowns
      .filter((item) => (item.title || '').toLowerCase().includes(q))
      .map((item) => ({ item, meta: computeCountdownMeta(item) }))
      .slice(0, 4)
  }, [subQueryTrimmed, countdowns])

  const jumpToSearchDate = (match: SubDateMatch) => {
    setViewYearMonth(match.year, match.month)
    setSelectedDateKey(match.dateKey)
    setActiveTab('calendar')
    setSubQuery('')
  }

  const openTodoFromSearch = (dateKey: string, mark: MarkItem) => {
    const [y, m] = dateKey.split('-').map(Number)
    setSubQuery('')
    setViewYearMonth(y, m)
    setSelectedDateKey(dateKey)
    setActiveTab('calendar')
    openQuickTodo(dateKey, mark)
  }

  const openCountdownFromSearch = () => {
    setSubQuery('')
    setActiveTab('countdown')
  }

  // 快搜浮层快捷键：Enter 直达日期，Esc 关闭浮层
  useEffect(() => {
    if (!subQueryTrimmed) return
    const handleSubKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setSubQuery('')
      } else if (e.key === 'Enter' && subDate) {
        e.preventDefault()
        setViewYearMonth(subDate.year, subDate.month)
        setSelectedDateKey(subDate.dateKey)
        setActiveTab('calendar')
        setSubQuery('')
      }
    }
    window.addEventListener('keydown', handleSubKeyDown)
    return () => window.removeEventListener('keydown', handleSubKeyDown)
  }, [subQueryTrimmed, subDate, setViewYearMonth, setSelectedDateKey, setActiveTab])

  // 全局快捷键：Cmd/Ctrl + 1~5 切一级页面（待办/万年历/番茄/倒计时/倒数日），Cmd/Ctrl + , 开关设置
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
      if (e.key === '1') {
        e.preventDefault()
        setActiveTab('todo')
      } else if (e.key === '2') {
        e.preventDefault()
        setActiveTab('calendar')
      } else if (e.key === '3') {
        e.preventDefault()
        setActiveTab('pomodoro')
      } else if (e.key === '4') {
        e.preventDefault()
        setActiveTab('timer')
      } else if (e.key === '5') {
        e.preventDefault()
        setActiveTab('countdown')
      } else if (e.key === ',' || e.code === 'Comma') {
        e.preventDefault()
        setSettingsOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [setActiveTab])

  if (compact) {
    return (
      <>
        <CompactDetachBar />
        <QuickTodoModal />
      </>
    )
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FFFFFF] text-ink dark:bg-[#161920]">
      <SideRail onOpenSettings={() => setSettingsOpen(true)} />

      <main className="h-full min-w-0 flex-1 overflow-hidden">
        {activeTab === 'todo' && <TodoView />}
        {activeTab === 'calendar' && <CalendarView />}
        {activeTab === 'pomodoro' && <PomodoroView />}
        {activeTab === 'timer' && <TimerView />}
        {activeTab === 'countdown' && <CountdownView />}
      </main>

      {subQueryTrimmed && (
        <div
          className="animate-modal-in fixed top-3 left-1/2 z-50 w-[460px] max-w-[90vw] -translate-x-1/2 rounded-2xl border border-black/[0.08] bg-white/96 shadow-2xl backdrop-blur-md dark:border-white/[0.1] dark:bg-[#1E222B]/96 dark:shadow-black/50"
          role="dialog"
          aria-label="全局快搜结果"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <div className="min-w-0 truncate text-[12px] font-semibold text-muted">
              快搜 · <span className="text-accent">{subQueryTrimmed}</span>
            </div>
            <button
              type="button"
              onClick={() => setSubQuery('')}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[14px] leading-none text-faint transition-colors hover:bg-hover hover:text-ink"
              title="清除（Esc）"
              aria-label="清除快搜"
            >
              ×
            </button>
          </div>

          <div className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
            {subDate && (
              <button
                type="button"
                onClick={() => jumpToSearchDate(subDate)}
                className="mb-1 flex w-full items-center gap-2 rounded-xl bg-accent-soft px-3 py-2.5 text-left transition-colors hover:brightness-[0.98]"
              >
                <span className="text-[15px]">📅</span>
                <span className="flex-1 truncate text-[13px] font-semibold text-accent">
                  跳转到 {subDate.year}年{subDate.month}月{subDate.day}日
                </span>
                <span className="rounded-md border border-line bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-muted dark:bg-white/[0.06]">
                  Enter
                </span>
              </button>
            )}

            {subTodoMatches.length > 0 && (
              <div className="mb-1">
                <div className="px-2 py-1 text-[10.5px] font-semibold tracking-wide text-faint">待办</div>
                {subTodoMatches.map(({ dateKey, mark }) => (
                  <button
                    key={`${dateKey}_${mark.id}`}
                    type="button"
                    onClick={() => openTodoFromSearch(dateKey, mark)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-hover"
                  >
                    <span
                      className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border text-[10px] font-bold ${
                        mark.done
                          ? 'border-accent bg-accent text-white'
                          : 'border-line-strong bg-elevated text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-[13px] font-medium ${
                          mark.done ? 'text-faint line-through' : 'text-ink'
                        }`}
                      >
                        {mark.title || '未命名待办'}
                      </span>
                      {mark.note && (
                        <span className="block truncate text-[11px] text-muted">{mark.note}</span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-muted">
                      {formatSearchDatePill(dateKey)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {subCountdownMatches.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[10.5px] font-semibold tracking-wide text-faint">倒数纪念日</div>
                {subCountdownMatches.map(({ item, meta }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={openCountdownFromSearch}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-hover"
                  >
                    <span className="text-[15px]">{item.emoji || '⏳'}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{item.title}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                        meta.status === 'today'
                          ? 'bg-accent-soft text-accent'
                          : 'bg-subtle text-muted'
                      }`}
                    >
                      {meta.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {!subDate && subTodoMatches.length === 0 && subCountdownMatches.length === 0 && (
              <div className="px-3 py-8 text-center">
                <div className="text-[13px] font-medium text-muted">没有找到匹配的待办或倒数日</div>
                <div className="mt-1 text-[11.5px] text-faint">
                  试试输入日期，如 2027-05-01、5月1日，回车直达万年历
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div
        className="pointer-events-none fixed bottom-[22px] left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`max-w-[min(420px,82vw)] animate-toast-in rounded-full border px-[15px] py-[9px] text-[12.5px] font-medium tabular-nums shadow-md dark:shadow-black/40 ${TOAST_STYLE[toast.type]}`}
            role="status"
          >
            {toast.message}
          </div>
        ))}
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <QuickTodoModal />
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  )
}
