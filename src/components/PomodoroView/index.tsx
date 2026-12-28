import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Check,
  Clock,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  X,
  Zap
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { formatDurationMs, formatTimeClock, getMonthKey, getTodayKey } from '../../utils/date'
import type { PomodoroMode } from '../../types/riji'
import './PomodoroView.css'

const DIAL_RADIUS = 92
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS

const MODES: ReadonlyArray<{ id: PomodoroMode; label: string; emoji: string; hint: string }> = [
  { id: 'focus', label: '专注', emoji: '🍅', hint: '心无旁骛地完成一件事' },
  { id: 'shortBreak', label: '短休', emoji: '☕', hint: '起身活动，放松眼睛' },
  { id: 'longBreak', label: '长休', emoji: '🌿', hint: '深度休息，为下一轮蓄力' }
]

function modeEmoji(mode: PomodoroMode): string {
  return MODES.find((m) => m.id === mode)?.emoji || '🍅'
}

function modeLabel(mode: PomodoroMode): string {
  return MODES.find((m) => m.id === mode)?.label || '专注'
}

export default function PomodoroView() {
  const {
    settings,
    updateSettings,
    pomodoro,
    startPomodoro,
    pausePomodoro,
    resetPomodoro,
    skipPomodoro,
    setPomodoroMode,
    setPomodoroTag,
    pendingRegexPomo,
    confirmReplacePomodoro,
    dismissPendingRegexPomo,
    openFloatFor,
    pomodorosByMonth,
    ensureMonthLoaded,
    pushToast
  } = useApp()

  const todayKey = getTodayKey()
  const monthKey = getMonthKey(todayKey)

  const [customOpen, setCustomOpen] = useState(false)
  const [customInput, setCustomInput] = useState('')
  const [addingTag, setAddingTag] = useState(false)
  const [tagDraft, setTagDraft] = useState('')

  useEffect(() => {
    ensureMonthLoaded(monthKey)
  }, [monthKey, ensureMonthLoaded])

  const records = useMemo(
    () =>
      [...(pomodorosByMonth[monthKey]?.[todayKey] ?? [])].sort(
        (a, b) => a.completedAt - b.completedAt
      ),
    [pomodorosByMonth, monthKey, todayKey]
  )
  const totalFocusMin = records.reduce((sum, rec) => sum + (Number(rec.durationMin) || 0), 0)

  const tags = useMemo(() => {
    const list = [...settings.tags]
    if (pomodoro.tag && !list.includes(pomodoro.tag)) list.push(pomodoro.tag)
    return list
  }, [settings.tags, pomodoro.tag])

  const isRunning = pomodoro.status === 'running'
  const isPaused = pomodoro.status === 'paused'
  const isBreak = pomodoro.mode !== 'focus'
  const ringColor = isBreak ? 'var(--badge-rest)' : 'var(--accent-pomo)'
  const currentMin = Math.max(1, Math.round(pomodoro.durationMs / 60000))

  const ratio =
    pomodoro.durationMs > 0
      ? Math.min(1, Math.max(0, pomodoro.remainingMs / pomodoro.durationMs))
      : 0
  const dashOffset = DIAL_CIRCUMFERENCE * (1 - ratio)

  const remainingText = formatDurationMs(pomodoro.remainingMs)
  const statusText = isRunning
    ? pomodoro.mode === 'focus'
      ? '专注中'
      : '休息中'
    : isPaused
      ? '已暂停'
      : '准备就绪'
  const mainLabel = isRunning ? '暂停' : isPaused ? '继续' : '开始'

  const modeMin = (mode: PomodoroMode): number => {
    if (mode === 'focus') return settings.pomodoro.focusMin
    if (mode === 'shortBreak') return settings.pomodoro.shortBreakMin
    return settings.pomodoro.longBreakMin
  }

  const handleMainAction = () => {
    if (isRunning) pausePomodoro()
    else startPomodoro()
  }

  const handleModeChange = (mode: PomodoroMode) => {
    if (mode === pomodoro.mode) return
    if (isRunning) {
      pushToast('当前计时进行中，请先暂停或重置后再切换模式', 'info')
      return
    }
    setPomodoroMode(mode)
    setCustomOpen(false)
  }

  const toggleCustom = () => {
    setCustomInput(String(currentMin))
    setCustomOpen((prev) => !prev)
  }

  const handleApplyCustom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const parsed = Number(customInput)
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 180) {
      pushToast('请输入 1~180 之间的分钟数', 'warning')
      return
    }
    const safeMin = Math.round(parsed)
    resetPomodoro(safeMin)
    pushToast(`已将本次${modeLabel(pomodoro.mode)}时长设为 ${safeMin} 分钟`, 'success')
    setCustomOpen(false)
  }

  const handleAddTag = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const clean = tagDraft.trim().slice(0, 12)
    if (!clean) {
      setAddingTag(false)
      setTagDraft('')
      return
    }
    if (!settings.tags.includes(clean)) {
      updateSettings({ tags: [...settings.tags, clean] })
      pushToast(`已新增标签「${clean}」`, 'success')
    }
    setPomodoroTag(clean)
    setAddingTag(false)
    setTagDraft('')
  }

  return (
    <div className="pomodoro-view">
      {pendingRegexPomo && (
        <div className="pomo-conflict" role="alertdialog" aria-label="替换专注确认">
          <span className="pomo-conflict__icon" aria-hidden="true">
            <Zap size={15} />
          </span>
          <p className="pomo-conflict__text">
            当前专注进行中，是否替换为快捷指令「<strong>{pendingRegexPomo.raw}</strong>」？
            <span className="pomo-conflict__meta">
              新时长 {pendingRegexPomo.durationMin} 分钟
              {pendingRegexPomo.tag ? ` · ${pendingRegexPomo.tag}` : ''}
            </span>
          </p>
          <div className="pomo-conflict__actions">
            <button type="button" className="btn btn-sm btn-ghost" onClick={dismissPendingRegexPomo}>
              保留当前
            </button>
            <button type="button" className="btn btn-sm pomo-btn-coral" onClick={confirmReplacePomodoro}>
              替换并开始
            </button>
          </div>
        </div>
      )}

      <div className="pomodoro-grid">
        <section className="pomo-stage" aria-label="番茄钟">
          <div className="pomo-modes" role="tablist" aria-label="番茄钟模式">
            {MODES.map((m) => {
              const active = pomodoro.mode === m.id
              const locked = isRunning && !active
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`pomo-mode-btn${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
                  title={locked ? '计时进行中，请先暂停或重置后再切换' : m.hint}
                  onClick={() => handleModeChange(m.id)}
                >
                  <span className="pomo-mode-btn__emoji" aria-hidden="true">
                    {m.emoji}
                  </span>
                  <span>{m.label}</span>
                  <span className="pomo-mode-btn__min">{modeMin(m.id)}m</span>
                </button>
              )
            })}
          </div>

          <div className="pomo-dial">
            <svg
              className="pomo-dial__svg"
              viewBox="0 0 220 220"
              width="220"
              height="220"
              role="img"
              aria-label={`${modeLabel(pomodoro.mode)}剩余 ${remainingText}`}
            >
              <circle
                cx="110"
                cy="110"
                r="103"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="1.2"
              />
              <circle
                cx="110"
                cy="110"
                r={DIAL_RADIUS}
                fill="none"
                stroke="var(--bg-subtle)"
                strokeWidth="9"
              />
              <circle
                className="pomo-dial__progress"
                cx="110"
                cy="110"
                r={DIAL_RADIUS}
                fill="none"
                stroke={ringColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={DIAL_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 110 110)"
              />
            </svg>
            <div className="pomo-dial__center">
              <span className="pomo-dial__emoji" aria-hidden="true">
                {modeEmoji(pomodoro.mode)}
              </span>
              <span className={`pomo-dial__time${remainingText.length > 5 ? ' is-long' : ''}`}>
                {remainingText}
              </span>
              <span className={`pomo-dial__status is-${pomodoro.status}`}>{statusText}</span>
            </div>
          </div>

          <button type="button" className="pomo-custom-toggle" onClick={toggleCustom}>
            <Clock size={12} />
            <span>
              本次 {currentMin} 分钟 · 自定义时长
            </span>
            {customOpen ? <X size={12} /> : <Plus size={12} />}
          </button>

          {customOpen && (
            <form className="pomo-custom" onSubmit={handleApplyCustom}>
              <input
                className="pomo-custom__input"
                type="number"
                min={1}
                max={180}
                step={1}
                value={customInput}
                aria-label="自定义本次时长（分钟）"
                autoFocus
                onChange={(e) => setCustomInput(e.target.value)}
              />
              <span className="pomo-custom__unit">分钟</span>
              <button type="submit" className="btn btn-sm pomo-btn-coral">
                应用
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setCustomOpen(false)}
              >
                取消
              </button>
            </form>
          )}

          <div className="pomo-tags">
            <span className="pomo-tags__label">专注标签</span>
            <div className="pomo-tags__list">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`pomo-tag${pomodoro.tag === tag ? ' is-active' : ''}`}
                  aria-pressed={pomodoro.tag === tag}
                  onClick={() => setPomodoroTag(tag)}
                >
                  {tag}
                </button>
              ))}
              {addingTag ? (
                <form className="pomo-tag-add" onSubmit={handleAddTag}>
                  <input
                    className="pomo-tag-add__input"
                    type="text"
                    value={tagDraft}
                    maxLength={12}
                    placeholder="新标签"
                    aria-label="新标签名称"
                    autoFocus
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setAddingTag(false)
                        setTagDraft('')
                      }
                    }}
                  />
                  <button type="submit" className="pomo-tag-add__btn" title="确认添加">
                    <Check size={12} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="pomo-tag pomo-tag--add"
                  title="新增自定义标签"
                  onClick={() => setAddingTag(true)}
                >
                  <Plus size={12} />
                  标签
                </button>
              )}
            </div>
          </div>

          <div className="pomo-actions">
            <button
              type="button"
              className="pomo-action-btn"
              title="重置当前阶段"
              aria-label="重置当前阶段"
              onClick={() => resetPomodoro()}
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              className={`pomo-main-btn${isRunning ? ' is-running' : ''}${isBreak ? ' is-break' : ''}`}
              onClick={handleMainAction}
            >
              {isRunning ? (
                <Pause size={17} fill="currentColor" />
              ) : (
                <Play size={17} fill="currentColor" />
              )}
              <span>{mainLabel}</span>
            </button>
            <button
              type="button"
              className="pomo-action-btn"
              title="跳过当前阶段"
              aria-label="跳过当前阶段"
              onClick={() => skipPomodoro()}
            >
              <SkipForward size={16} />
            </button>
            <button
              type="button"
              className="pomo-float-btn"
              title="以迷你悬浮窗运行"
              onClick={() => openFloatFor('pomodoro')}
            >
              <PictureInPicture2 size={15} />
              <span>迷你悬浮</span>
            </button>
          </div>
        </section>

        <section className="pomo-today" aria-label="今日专注轨迹">
          <header className="pomo-today__head">
            <div className="pomo-today__heading">
              <h2 className="pomo-today__title">今日专注轨迹</h2>
              <p className="pomo-today__date">{todayKey}</p>
            </div>
            <span className="pomo-today__pill">
              {records.length} 次 · {totalFocusMin}m
            </span>
          </header>

          <div className="pomo-stats">
            <div className="pomo-stat">
              <span className="pomo-stat__icon" aria-hidden="true">
                <Timer size={14} />
              </span>
              <span className="pomo-stat__body">
                <span className="pomo-stat__value">
                  {records.length}
                  <em>次</em>
                </span>
                <span className="pomo-stat__label">已完成番茄</span>
              </span>
            </div>
            <div className="pomo-stat">
              <span className="pomo-stat__icon" aria-hidden="true">
                <Clock size={14} />
              </span>
              <span className="pomo-stat__body">
                <span className="pomo-stat__value">
                  {totalFocusMin}
                  <em>分钟</em>
                </span>
                <span className="pomo-stat__label">累计专注时长</span>
              </span>
            </div>
          </div>

          {records.length === 0 ? (
            <div className="pomo-empty">
              <span className="pomo-empty__emoji" aria-hidden="true">
                🍅
              </span>
              <p className="pomo-empty__title">今天还没有专注记录</p>
              <p className="pomo-empty__desc">
                点击「开始」开启第一轮专注，完成的番茄会在这里按时间排列，也会点亮日历上的专注热力图。
              </p>
            </div>
          ) : (
            <ul className="pomo-timeline">
              {records.map((rec, idx) => (
                <li key={rec.id} className="pomo-timeline__item">
                  <span className="pomo-timeline__index" aria-hidden="true">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="pomo-timeline__dot" aria-hidden="true" />
                  <span className="pomo-timeline__time">{formatTimeClock(rec.completedAt)}</span>
                  <span className="pomo-timeline__tag" title={rec.tag}>
                    {rec.tag}
                  </span>
                  <span className="pomo-timeline__dur">{rec.durationMin} 分钟</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
