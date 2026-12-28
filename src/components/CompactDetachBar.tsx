import { Maximize2, Pause, Play, RotateCcw } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { platform } from '../platform/index'
import { formatDurationMs } from '../utils/date'
import type { PomodoroMode, TimerStatus } from '../types/riji'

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

export default function CompactDetachBar() {
  const {
    pomodoro,
    shortTimers,
    startPomodoro,
    pausePomodoro,
    resetPomodoro,
    toggleShortTimer,
    resetShortTimer,
    removeShortTimer
  } = useApp()

  const isDesktop = platform.runtime === 'desktop'

  const runningShort = shortTimers
    .filter((t) => t.status === 'running')
    .sort((a, b) => (a.endAt ?? Number.MAX_SAFE_INTEGER) - (b.endAt ?? Number.MAX_SAFE_INTEGER))[0]
  const pausedShort = shortTimers
    .filter((t) => t.status === 'paused')
    .sort((a, b) => a.remainingMs - b.remainingMs)[0]

  let kind: 'pomodoro' | 'timer' = 'pomodoro'
  let timerId: string | undefined
  let status: TimerStatus = pomodoro.status
  let remainingMs = pomodoro.remainingMs
  let icon = modeIcon(pomodoro.mode)
  let label = pomodoro.tag || modeLabel(pomodoro.mode)

  if (pomodoro.status === 'running') {
    kind = 'pomodoro'
  } else if (runningShort) {
    kind = 'timer'
    timerId = runningShort.id
    status = runningShort.status
    remainingMs = runningShort.remainingMs
    icon = '⏱'
    label = runningShort.title
  } else if (pomodoro.status === 'paused') {
    kind = 'pomodoro'
  } else if (pausedShort) {
    kind = 'timer'
    timerId = pausedShort.id
    status = pausedShort.status
    remainingMs = pausedShort.remainingMs
    icon = '⏱'
    label = pausedShort.title
  } else {
    kind = 'pomodoro'
    status = pomodoro.status
    remainingMs = pomodoro.remainingMs
    icon = modeIcon(pomodoro.mode)
    label = pomodoro.tag || modeLabel(pomodoro.mode)
  }

  const isRunning = status === 'running'

  const handleToggle = () => {
    if (kind === 'pomodoro') {
      if (pomodoro.status === 'running') pausePomodoro()
      else startPomodoro()
    } else if (timerId) {
      toggleShortTimer(timerId)
    }
  }

  const handleReset = () => {
    if (kind === 'pomodoro') {
      resetPomodoro()
    } else if (timerId) {
      if (status === 'completed') removeShortTimer(timerId)
      else resetShortTimer(timerId)
    }
  }

  return (
    <div className="detach-shell">
      <div className="detach-bar">
        <div className="detach-bar__main">
          <span className="detach-bar__icon" aria-hidden="true">
            {icon}
          </span>
          <span className="detach-bar__time">{formatDurationMs(remainingMs)}</span>
          <span className="detach-bar__label" title={label}>
            {label}
          </span>
        </div>

        <div className="detach-bar__actions">
          <button
            type="button"
            className="detach-bar__btn"
            title={isRunning ? '暂停' : '开始'}
            aria-label={isRunning ? '暂停' : '开始'}
            onClick={handleToggle}
          >
            {isRunning ? <Pause size={15} strokeWidth={2} /> : <Play size={15} strokeWidth={2} />}
          </button>
          <button
            type="button"
            className="detach-bar__btn"
            title="重置"
            aria-label="重置"
            onClick={handleReset}
          >
            <RotateCcw size={14} strokeWidth={2} />
          </button>
          {isDesktop ? (
            <button
              type="button"
              className="detach-bar__expand"
              title="展开为完整界面"
              onClick={() => platform.window.restoreSize?.()}
            >
              <Maximize2 size={13} strokeWidth={2} />
              <span>展开</span>
            </button>
          ) : (
            <span className="detach-bar__hint">拖大窗口恢复完整界面</span>
          )}
        </div>
      </div>
    </div>
  )
}
