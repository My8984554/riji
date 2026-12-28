import { useMemo } from 'react'
import { CalendarDays, Hourglass, PictureInPicture2, Pin, Settings, Timer } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { computeCountdownMeta, formatDurationMs } from '../utils/date'
import type { MainTab, PomodoroMode } from '../types/riji'

const LOGO_SRC = `${import.meta.env.BASE_URL}logo.png`

const MAIN_TABS: ReadonlyArray<{ id: MainTab; label: string; Icon: typeof CalendarDays }> = [
  { id: 'calendar', label: '日历', Icon: CalendarDays },
  { id: 'pomodoro', label: '番茄钟', Icon: Timer },
  { id: 'countdown', label: '倒计时', Icon: Hourglass }
]

function modeLabel(mode: PomodoroMode): string {
  if (mode === 'focus') return '专注'
  if (mode === 'shortBreak') return '短休'
  return '长休'
}

function modeIcon(mode: PomodoroMode): string {
  if (mode === 'focus') return '🍅'
  if (mode === 'shortBreak') return '☕'
  return '🌿'
}

interface ActiveTimerDisplay {
  kind: 'pomodoro' | 'timer'
  timerId?: string
  icon: string
  label: string
  remainingMs: number
  status: 'running' | 'paused'
}

interface TopBarProps {
  onOpenSettings: () => void
}

export default function TopBar({ onOpenSettings }: TopBarProps) {
  const {
    activeTab,
    setActiveTab,
    setCountdownSubTab,
    countdowns,
    pomodoro,
    shortTimers,
    openFloatFor
  } = useApp()

  const pinnedCountdown = useMemo(() => {
    const pinned = countdowns
      .filter((item) => item.pinned === true)
      .map((item) => ({ item, meta: computeCountdownMeta(item) }))
    if (pinned.length === 0) return null
    pinned.sort((a, b) => {
      const aExpired = a.meta.daysLeft < 0
      const bExpired = b.meta.daysLeft < 0
      if (aExpired !== bExpired) return aExpired ? 1 : -1
      // 未过期：daysLeft 越小越靠前；已过期：越接近今天越靠前
      return aExpired ? b.meta.daysLeft - a.meta.daysLeft : a.meta.daysLeft - b.meta.daysLeft
    })
    return pinned[0]
  }, [countdowns])

  const activeTimer = useMemo<ActiveTimerDisplay | null>(() => {
    const runningShort = shortTimers
      .filter((t) => t.status === 'running')
      .sort((a, b) => (a.endAt ?? Number.MAX_SAFE_INTEGER) - (b.endAt ?? Number.MAX_SAFE_INTEGER))
    const pausedShort = shortTimers
      .filter((t) => t.status === 'paused')
      .sort((a, b) => a.remainingMs - b.remainingMs)

    if (pomodoro.status === 'running') {
      return {
        kind: 'pomodoro',
        icon: modeIcon(pomodoro.mode),
        label: pomodoro.tag || modeLabel(pomodoro.mode),
        remainingMs: pomodoro.remainingMs,
        status: 'running'
      }
    }
    if (runningShort.length > 0) {
      const nearest = runningShort[0]
      return {
        kind: 'timer',
        timerId: nearest.id,
        icon: '⏱',
        label: nearest.title,
        remainingMs: nearest.remainingMs,
        status: 'running'
      }
    }
    if (pomodoro.status === 'paused') {
      return {
        kind: 'pomodoro',
        icon: modeIcon(pomodoro.mode),
        label: pomodoro.tag || modeLabel(pomodoro.mode),
        remainingMs: pomodoro.remainingMs,
        status: 'paused'
      }
    }
    if (pausedShort.length > 0) {
      const nearest = pausedShort[0]
      return {
        kind: 'timer',
        timerId: nearest.id,
        icon: '⏱',
        label: nearest.title,
        remainingMs: nearest.remainingMs,
        status: 'paused'
      }
    }
    return null
  }, [pomodoro, shortTimers])

  const jumpToTimer = () => {
    if (!activeTimer) return
    if (activeTimer.kind === 'pomodoro') {
      setActiveTab('pomodoro')
    } else {
      setActiveTab('countdown')
      setCountdownSubTab('short')
    }
  }

  const jumpToCountdown = () => {
    setActiveTab('countdown')
    setCountdownSubTab('long')
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="topbar-brand">
          <img className="topbar-logo" src={LOGO_SRC} alt="日迹" draggable={false} />
          <span className="topbar-brand__name">日迹</span>
        </div>
        <nav className="topbar-tabs" aria-label="主视图切换">
          {MAIN_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`topbar-tab${activeTab === id ? ' is-active' : ''}`}
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={15} strokeWidth={1.9} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="topbar-right">
        {pinnedCountdown && (
          <button
            type="button"
            className="topbar-pill topbar-pin"
            title={`${pinnedCountdown.item.title} · ${pinnedCountdown.meta.effectiveDate}`}
            onClick={jumpToCountdown}
          >
            <Pin size={12} strokeWidth={2} className="topbar-pin__pin" />
            <span className="topbar-pill__emoji">{pinnedCountdown.item.emoji || '📌'}</span>
            <span className="topbar-pill__title">{pinnedCountdown.item.title}</span>
            <span className="topbar-pill__value">
              {pinnedCountdown.meta.daysLeft === 0
                ? '今天'
                : pinnedCountdown.meta.daysLeft > 0
                  ? `${pinnedCountdown.meta.daysLeft}天`
                  : `过${Math.abs(pinnedCountdown.meta.daysLeft)}天`}
            </span>
          </button>
        )}

        {activeTimer && (
          <div
            className={`topbar-pill topbar-timer-pill${activeTimer.status === 'running' ? ' is-running' : ' is-paused'}`}
            role="group"
            aria-label="运行中计时器"
          >
            <button type="button" className="topbar-pill__main" title="返回计时视图" onClick={jumpToTimer}>
              <span className="topbar-pill__icon" aria-hidden="true">
                {activeTimer.icon}
              </span>
              <span className="topbar-pill__label">{activeTimer.label}</span>
              <span className="topbar-pill__time">{formatDurationMs(activeTimer.remainingMs)}</span>
            </button>
            <button
              type="button"
              className="topbar-pill__float"
              title="弹出迷你悬浮窗"
              aria-label="弹出迷你悬浮窗"
              onClick={() => openFloatFor(activeTimer.kind === 'pomodoro' ? 'pomodoro' : activeTimer.timerId)}
            >
              <PictureInPicture2 size={14} strokeWidth={1.9} />
            </button>
          </div>
        )}

        <button
          type="button"
          className="icon-button"
          title="设置"
          aria-label="打开设置"
          onClick={onOpenSettings}
        >
          <Settings size={18} strokeWidth={1.9} />
        </button>
      </div>
    </header>
  )
}
