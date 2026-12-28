import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import {
  CalendarDays,
  Check,
  ChevronRight,
  CloudRain,
  Pause,
  PanelRightClose,
  PanelRightOpen,
  PictureInPicture2,
  Play,
  Plus,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
  Zap
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { formatDurationMs, formatTimeClock, getMonthKey, getTodayKey } from '../../utils/date'
import type { AmbientSoundKind, PomodoroMode } from '../../types/riji'

const DIAL_SIZE = 228
const DIAL_CENTER = DIAL_SIZE / 2
const TICK_COUNT = 96
const TICK_OUTER = 110
const TICK_INNER = 101

const MODES: ReadonlyArray<{ id: PomodoroMode; label: string; hint: string }> = [
  { id: 'focus', label: '番茄计时', hint: '心无旁骛地完成一件事' },
  { id: 'shortBreak', label: '短休', hint: '起身活动，放松眼睛' },
  { id: 'longBreak', label: '长休', hint: '深度休息，为下一轮蓄力' }
]

const AMBIENT_OPTIONS: ReadonlyArray<{
  id: AmbientSoundKind
  label: string
  hint: string
}> = [
  { id: 'off', label: '关闭', hint: '关闭环境白噪音' },
  { id: 'rain', label: '柔雨声', hint: '柔和细雨声' },
  { id: 'pink', label: '粉红噪音', hint: '均匀粉红噪音' },
  { id: 'breeze', label: '轻柔微风', hint: '轻柔微风拂过' }
]

const CONFETTI_COLORS = [
  'var(--color-accent)',
  '#E85D4A',
  '#F2B84B',
  '#1F9D6D',
  '#8B5CF6',
  '#38BDF8'
]

interface ConfettiParticle {
  tx: number
  ty: number
  rot: number
  size: number
  color: string
  round: boolean
}

const CONFETTI_PARTICLES: ConfettiParticle[] = Array.from({ length: 18 }, (_, i) => {
  const angle = (i * 360) / 18 + (i % 2 === 0 ? 6 : -6)
  const rad = (angle * Math.PI) / 180
  const distance = 64 + ((i * 17) % 44)
  return {
    tx: Math.round(Math.cos(rad) * distance),
    ty: Math.round(Math.sin(rad) * distance),
    rot: (i % 2 === 0 ? 1 : -1) * (120 + ((i * 37) % 180)),
    size: i % 3 === 0 ? 5 : 4,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    round: i % 4 === 0
  }
})

interface TickLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

const TICK_LINES: TickLine[] = Array.from({ length: TICK_COUNT }, (_, i) => {
  const rad = ((i * 360) / TICK_COUNT - 90) * (Math.PI / 180)
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x1: DIAL_CENTER + cos * TICK_INNER,
    y1: DIAL_CENTER + sin * TICK_INNER,
    x2: DIAL_CENTER + cos * TICK_OUTER,
    y2: DIAL_CENTER + sin * TICK_OUTER
  }
})

const TOP_ICON_BTN =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border-none bg-transparent p-0 text-muted transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.07]'
const TOP_ICON_BTN_ACCENT =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border-none bg-accent-soft p-0 text-accent transition-colors hover:bg-accent-soft hover:text-accent'

const INPUT_BASE =
  'h-9 w-full rounded-lg border border-transparent bg-[#F6F7F9] px-3 text-[12.5px] text-ink transition-colors placeholder:text-faint focus:border-accent focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:focus:bg-white/[0.07]'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable || target.closest('[contenteditable="true"]') !== null
}

function modeLabel(mode: PomodoroMode): string {
  return MODES.find((m) => m.id === mode)?.label || '番茄计时'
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
    setActiveTab,
    pushToast,
    lastFocusCompletedAt
  } = useApp()

  const todayKey = getTodayKey()
  const monthKey = getMonthKey(todayKey)

  const [customOpen, setCustomOpen] = useState(false)
  const [customInput, setCustomInput] = useState('')
  const [tagMenuOpen, setTagMenuOpen] = useState(false)
  const [addingTag, setAddingTag] = useState(false)
  const [tagDraft, setTagDraft] = useState('')
  const [overviewOpen, setOverviewOpen] = useState(true)
  const [ambientOpen, setAmbientOpen] = useState(false)
  const [confettiActive, setConfettiActive] = useState(false)
  const lastSeenFocusRef = useRef<number>(lastFocusCompletedAt)

  useEffect(() => {
    ensureMonthLoaded(monthKey)
  }, [monthKey, ensureMonthLoaded])

  useEffect(() => {
    if (!customOpen && !tagMenuOpen && !ambientOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCustomOpen(false)
        setTagMenuOpen(false)
        setAddingTag(false)
        setAmbientOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [customOpen, tagMenuOpen, ambientOpen])

  useEffect(() => {
    if (lastFocusCompletedAt <= 0) return
    if (lastSeenFocusRef.current === lastFocusCompletedAt) return
    lastSeenFocusRef.current = lastFocusCompletedAt
    setConfettiActive(true)
    const timer = window.setTimeout(() => setConfettiActive(false), 1250)
    return () => window.clearTimeout(timer)
  }, [lastFocusCompletedAt])

  const todayRecords = useMemo(
    () =>
      [...(pomodorosByMonth[monthKey]?.[todayKey] ?? [])].sort(
        (a, b) => a.completedAt - b.completedAt
      ),
    [pomodorosByMonth, monthKey, todayKey]
  )
  const monthRecords = useMemo(
    () => Object.values(pomodorosByMonth[monthKey] ?? {}).flat(),
    [pomodorosByMonth, monthKey]
  )
  const todayCount = todayRecords.length
  const todayFocusMin = todayRecords.reduce((sum, rec) => sum + (Number(rec.durationMin) || 0), 0)
  const monthCount = monthRecords.length
  const monthFocusMin = monthRecords.reduce((sum, rec) => sum + (Number(rec.durationMin) || 0), 0)

  const tags = useMemo(() => {
    const list = [...settings.tags]
    if (pomodoro.tag && !list.includes(pomodoro.tag)) list.push(pomodoro.tag)
    return list
  }, [settings.tags, pomodoro.tag])

  const soundEnabled = settings.pomodoro.soundEnabled !== false
  const ambientSound = settings.ambientSound
  const ambientActive = ambientSound !== 'off'
  const isRunning = pomodoro.status === 'running'
  const isPaused = pomodoro.status === 'paused'
  const isBreak = pomodoro.mode !== 'focus'
  const currentMin = Math.max(1, Math.round(pomodoro.durationMs / 60000))

  const elapsedRatio =
    pomodoro.durationMs > 0
      ? Math.min(1, Math.max(0, 1 - pomodoro.remainingMs / pomodoro.durationMs))
      : 0
  const litTicks = Math.round(elapsedRatio * TICK_COUNT)

  const remainingText = formatDurationMs(pomodoro.remainingMs)
  const mainLabel = isRunning ? '暂停' : isPaused ? '继续' : '开始'

  const handleMainAction = () => {
    if (isRunning) pausePomodoro()
    else startPomodoro()
  }

  // 非输入态空格键一键开始 / 暂停；焦点在按钮等可交互元素上时交给原生行为避免重复触发
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.repeat) return
      if (isEditableTarget(e.target)) return
      if (customOpen || tagMenuOpen || ambientOpen) return
      if (document.querySelector('[aria-modal="true"]')) return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('button, a, [role="button"], [role="tab"], [role="option"], [role="listbox"]')
      ) {
        return
      }
      e.preventDefault()
      if (isRunning) pausePomodoro()
      else startPomodoro()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isRunning, pausePomodoro, startPomodoro, customOpen, tagMenuOpen, ambientOpen])

  const handleModeChange = (mode: PomodoroMode) => {
    if (mode === pomodoro.mode) return
    if (isRunning) {
      pushToast('当前计时进行中，请先暂停或重置后再切换模式', 'info')
      return
    }
    setPomodoroMode(mode)
  }

  const toggleCustom = () => {
    setCustomInput(String(currentMin))
    setTagMenuOpen(false)
    setAmbientOpen(false)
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
    setTagMenuOpen(false)
  }

  const toggleSound = () => {
    updateSettings({ pomodoro: { soundEnabled: !soundEnabled } })
  }

  const handleSelectAmbient = (kind: AmbientSoundKind) => {
    updateSettings({ ambientSound: kind })
    setAmbientOpen(false)
    if (kind === 'off') {
      pushToast('已关闭专注白噪音', 'info')
    } else {
      const label = AMBIENT_OPTIONS.find((o) => o.id === kind)?.label || kind
      pushToast(`已切换白噪音：${label}（仅专注计时运行期间自动播放）`, 'success')
    }
  }

  return (
    <div
      className={`grid h-full min-h-0 bg-white dark:bg-[#161920] ${
        overviewOpen ? 'grid-cols-[1.06fr_0.94fr]' : 'grid-cols-1'
      }`}
    >
      {/* 左栏：计时舞台 */}
      <section
        className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${
          overviewOpen ? 'border-r border-black/[0.06] dark:border-white/[0.06]' : ''
        }`}
        aria-label="番茄专注"
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-6">
          <h1 className="m-0 shrink-0 text-[17px] font-semibold tracking-[0.01em] whitespace-nowrap text-ink">
            番茄专注
          </h1>

          <div
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F2F3F6] p-[3px] dark:bg-white/[0.06]"
            role="tablist"
            aria-label="番茄钟模式"
          >
            {MODES.map((m) => {
              const active = pomodoro.mode === m.id
              const locked = isRunning && !active
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`inline-flex h-7 items-center rounded-full border-none px-2.5 text-[11px] whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white font-semibold text-ink shadow-sm dark:bg-[#2A2F3A]'
                      : 'bg-transparent font-medium text-muted hover:text-ink'
                  }${locked ? ' cursor-not-allowed opacity-45' : ''}`}
                  title={locked ? '计时进行中，请先暂停或重置后再切换' : m.hint}
                  onClick={() => handleModeChange(m.id)}
                >
                  {m.label}
                </button>
              )
            })}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <div className="relative">
              <button
                type="button"
                className={TOP_ICON_BTN}
                title="自定义本次时长"
                aria-label="自定义本次时长"
                aria-expanded={customOpen}
                onClick={toggleCustom}
              >
                <SlidersHorizontal size={16} strokeWidth={1.9} />
              </button>
              {customOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setCustomOpen(false)}
                    aria-hidden="true"
                  />
                  <form
                    className="absolute top-full right-0 z-30 mt-2 flex w-[188px] animate-banner-in flex-col gap-2 rounded-xl border border-black/[0.06] bg-white p-3 shadow-xl dark:border-white/[0.08] dark:bg-[#1D2129]"
                    onSubmit={handleApplyCustom}
                  >
                    <span className="text-[11px] font-medium text-muted">
                      本次{modeLabel(pomodoro.mode)}时长
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        className="h-8 w-[64px] rounded-lg border border-transparent bg-[#F6F7F9] px-2 text-right font-mono text-[12.5px] text-ink tabular-nums focus:border-accent focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:focus:bg-white/[0.07]"
                        type="number"
                        min={1}
                        max={180}
                        step={1}
                        value={customInput}
                        aria-label="自定义本次时长（分钟）"
                        autoFocus
                        onChange={(e) => setCustomInput(e.target.value)}
                      />
                      <span className="text-[11px] text-faint">分钟</span>
                      <button
                        type="submit"
                        className="ml-auto inline-flex h-8 items-center justify-center rounded-full border-none bg-accent px-3 text-[11.5px] font-medium whitespace-nowrap text-white transition-colors hover:bg-accent-hover"
                      >
                        应用
                      </button>
                    </div>
                    <p className="m-0 text-[10.5px] leading-[1.5] text-faint">可设置 1–180 分钟</p>
                  </form>
                </>
              )}
            </div>
            <button
              type="button"
              className={TOP_ICON_BTN}
              title={soundEnabled ? '提示音已开启，点击静音' : '提示音已静音，点击开启'}
              aria-label={soundEnabled ? '关闭提示音' : '开启提示音'}
              aria-pressed={soundEnabled}
              onClick={toggleSound}
            >
              {soundEnabled ? (
                <Volume2 size={16} strokeWidth={1.9} />
              ) : (
                <VolumeX size={16} strokeWidth={1.9} />
              )}
            </button>
            <div className="relative">
              <button
                type="button"
                className={ambientActive ? TOP_ICON_BTN_ACCENT : TOP_ICON_BTN}
                title={`专注白噪音：${
                  AMBIENT_OPTIONS.find((o) => o.id === ambientSound)?.label || '关闭'
                }`}
                aria-label="专注白噪音"
                aria-haspopup="listbox"
                aria-expanded={ambientOpen}
                aria-pressed={ambientActive}
                onClick={() => {
                  setCustomOpen(false)
                  setTagMenuOpen(false)
                  setAmbientOpen((prev) => !prev)
                }}
              >
                <CloudRain size={16} strokeWidth={1.9} />
              </button>
              {ambientOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setAmbientOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    className="absolute top-full right-0 z-30 mt-2 w-[176px] animate-banner-in rounded-xl border border-black/[0.06] bg-white p-1.5 shadow-xl dark:border-white/[0.08] dark:bg-[#1D2129]"
                    role="listbox"
                    aria-label="专注白噪音"
                  >
                    {AMBIENT_OPTIONS.map((opt) => {
                      const active = ambientSound === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border-none px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                            active
                              ? 'bg-accent-soft font-medium text-accent'
                              : 'bg-transparent text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                          title={opt.hint}
                          onClick={() => handleSelectAmbient(opt.id)}
                        >
                          <span className="truncate">{opt.label}</span>
                          {active && <Check size={13} strokeWidth={2.4} />}
                        </button>
                      )
                    })}
                    <p className="m-0 mt-1 border-t border-black/[0.06] px-2.5 pt-1.5 text-[10px] leading-[1.5] text-faint dark:border-white/[0.08]">
                      仅在专注计时运行期间自动播放
                    </p>
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              className={TOP_ICON_BTN}
              title="以迷你悬浮窗运行"
              aria-label="迷你悬浮"
              onClick={() => openFloatFor('pomodoro')}
            >
              <PictureInPicture2 size={16} strokeWidth={1.9} />
            </button>
            <button
              type="button"
              className={TOP_ICON_BTN}
              title={overviewOpen ? '收起右侧进入纯净专注' : '展开概览与记录'}
              aria-label={overviewOpen ? '收起右侧进入纯净专注' : '展开概览与记录'}
              aria-pressed={!overviewOpen}
              onClick={() => setOverviewOpen((prev) => !prev)}
            >
              {overviewOpen ? (
                <PanelRightClose size={16} strokeWidth={1.9} />
              ) : (
                <PanelRightOpen size={16} strokeWidth={1.9} />
              )}
            </button>
          </div>
        </header>

        {pendingRegexPomo && (
          <div
            className="mx-6 mb-1 flex shrink-0 animate-banner-in items-center gap-2 rounded-xl border border-warning-line bg-warning-bg px-3 py-2"
            role="alertdialog"
            aria-label="替换专注确认"
          >
            <Zap size={14} className="shrink-0 text-warning" />
            <p className="m-0 min-w-0 flex-1 text-[11.5px] leading-[1.5] text-ink">
              当前专注进行中，是否替换为「
              <strong className="font-semibold text-warning [overflow-wrap:anywhere]">
                {pendingRegexPomo.raw}
              </strong>
              」？新时长 {pendingRegexPomo.durationMin} 分钟
              {pendingRegexPomo.tag ? ` · ${pendingRegexPomo.tag}` : ''}
            </p>
            <button
              type="button"
              className="inline-flex h-6 shrink-0 items-center rounded-full border-none bg-white/70 px-2.5 text-[11px] font-medium whitespace-nowrap text-ink transition-colors hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
              onClick={dismissPendingRegexPomo}
            >
              保留当前
            </button>
            <button
              type="button"
              className="inline-flex h-6 shrink-0 items-center rounded-full border-none bg-accent px-2.5 text-[11px] font-medium whitespace-nowrap text-white transition-colors hover:bg-accent-hover"
              onClick={confirmReplacePomodoro}
            >
              替换并开始
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-6 pb-4">
          {/* 专注标签入口 */}
          <div className="relative shrink-0">
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full border-none bg-transparent px-3 py-1 text-[12.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              aria-haspopup="listbox"
              aria-expanded={tagMenuOpen}
              title="切换专注标签"
              onClick={() => {
                setCustomOpen(false)
                setAmbientOpen(false)
                setTagMenuOpen((prev) => !prev)
                setAddingTag(false)
              }}
            >
              <span className="font-medium text-ink">{pomodoro.tag || '深度工作'}</span>
              <ChevronRight size={14} className="text-faint" aria-hidden="true" />
            </button>

            {tagMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => {
                    setTagMenuOpen(false)
                    setAddingTag(false)
                  }}
                  aria-hidden="true"
                />
                <div
                  className="absolute top-full left-1/2 z-30 mt-1.5 w-[192px] -translate-x-1/2 animate-banner-in rounded-xl border border-black/[0.06] bg-white p-1.5 shadow-xl dark:border-white/[0.08] dark:bg-[#1D2129]"
                  role="listbox"
                  aria-label="专注标签"
                >
                  <div className="flex max-h-[146px] flex-col gap-0.5 overflow-y-auto">
                    {tags.map((tag) => {
                      const active = pomodoro.tag === tag
                      return (
                        <button
                          key={tag}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border-none px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                            active
                              ? 'bg-accent/10 font-medium text-accent'
                              : 'bg-transparent text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                          onClick={() => {
                            setPomodoroTag(tag)
                            setTagMenuOpen(false)
                          }}
                        >
                          <span className="truncate">{tag}</span>
                          {active && <Check size={13} strokeWidth={2.4} />}
                        </button>
                      )
                    })}
                  </div>
                  {addingTag ? (
                    <form
                      className="mt-1 flex items-center gap-1 border-t border-black/[0.06] px-1 pt-2 dark:border-white/[0.08]"
                      onSubmit={handleAddTag}
                    >
                      <input
                        className={`${INPUT_BASE} h-8 min-w-0 flex-1 px-2 text-[12px]`}
                        type="text"
                        value={tagDraft}
                        maxLength={12}
                        placeholder="新标签名称"
                        aria-label="新标签名称"
                        autoFocus
                        onChange={(e) => setTagDraft(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border-none bg-accent px-2.5 text-[11.5px] font-medium whitespace-nowrap text-white transition-colors hover:bg-accent-hover"
                      >
                        添加
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-none bg-transparent px-2.5 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-black/[0.04] hover:text-ink dark:hover:bg-white/[0.06]"
                      onClick={() => setAddingTag(true)}
                    >
                      <Plus size={13} />
                      新建标签
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* 96 根放射刻度表盘 */}
          <div className="relative flex size-[228px] shrink-0 items-center justify-center">
            <svg
              className="block size-[228px]"
              viewBox="0 0 228 228"
              width="228"
              height="228"
              role="img"
              aria-label={`${modeLabel(pomodoro.mode)}剩余 ${remainingText}`}
            >
              {TICK_LINES.map((t, idx) => {
                const lit = idx < litTicks
                const frontier =
                  isRunning && lit && idx >= Math.max(0, litTicks - 2)
                return (
                  <line
                    key={idx}
                    x1={t.x1}
                    y1={t.y1}
                    x2={t.x2}
                    y2={t.y2}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    className={`${
                      lit
                        ? isBreak
                          ? 'stroke-[#10B981]'
                          : 'stroke-accent'
                        : 'stroke-[#E6E8EC] dark:stroke-white/[0.12]'
                    }${frontier ? ' animate-tick-pulse' : ''}`}
                  />
                )
              })}
            </svg>
            {confettiActive && (
              <div
                className="pointer-events-none absolute inset-0 overflow-visible"
                aria-hidden="true"
              >
                {CONFETTI_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className="confetti-particle absolute top-1/2 left-1/2 block"
                    style={
                      {
                        width: `${p.size}px`,
                        height: `${p.round ? p.size : p.size * 1.6}px`,
                        marginLeft: `-${p.size / 2}px`,
                        marginTop: `-${(p.round ? p.size : p.size * 1.6) / 2}px`,
                        backgroundColor: p.color,
                        borderRadius: p.round ? '999px' : '1px',
                        '--tx': `${p.tx}px`,
                        '--ty': `${p.ty}px`,
                        '--rot': `${p.rot}deg`
                      } as CSSProperties & Record<'--tx' | '--ty' | '--rot', string>
                    }
                  />
                ))}
              </div>
            )}
            <span
              className={`pointer-events-none absolute inset-0 flex items-center justify-center font-mono leading-none font-semibold tracking-[-0.02em] text-ink tabular-nums ${
                remainingText.length > 5 ? 'text-[34px]' : 'text-[42px]'
              }`}
              aria-live="off"
            >
              {remainingText}
            </span>
          </div>

          {/* 主按钮与轻量辅助操作 */}
          <div className="flex shrink-0 flex-col items-center gap-2">
            <button
              type="button"
              className="inline-flex h-10 min-w-[136px] items-center justify-center gap-1.5 rounded-full border-none bg-accent px-8 text-[14px] font-medium tracking-[0.02em] text-white shadow-[0_6px_16px_var(--color-accent-soft)] transition-all hover:bg-accent-hover active:translate-y-px"
              onClick={handleMainAction}
            >
              {isRunning ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
              <span>{mainLabel}</span>
            </button>
            {(isRunning || isPaused) && (
              <div className="flex items-center gap-2 text-[11px] text-faint">
                <button
                  type="button"
                  className="rounded-md border-none bg-transparent px-1.5 py-0.5 text-[11px] text-faint transition-colors hover:text-ink"
                  title="重置当前阶段"
                  onClick={() => resetPomodoro()}
                >
                  重置
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="rounded-md border-none bg-transparent px-1.5 py-0.5 text-[11px] text-faint transition-colors hover:text-ink"
                  title="跳过当前阶段"
                  onClick={() => skipPomodoro()}
                >
                  跳过
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 右栏：概览与专注记录 */}
      {overviewOpen && (
        <section
          className="flex min-h-0 min-w-0 flex-col overflow-hidden px-6 py-4"
          aria-label="专注概览与记录"
        >
        <div className="shrink-0">
          <h2 className="m-0 mb-3 text-[14px] font-semibold tracking-[0.01em] text-ink">概览</h2>
          <div className="mb-6 grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-[#F6F7F9] px-4 py-3 dark:bg-white/[0.04]">
              <span className="truncate text-[11px] text-muted">今日番茄</span>
              <span className="flex items-baseline gap-1">
                <span className="font-mono text-[22px] leading-none font-semibold tracking-[-0.01em] text-ink tabular-nums">
                  {todayCount}
                </span>
                <span className="text-[10.5px] text-faint">次</span>
              </span>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-[#F6F7F9] px-4 py-3 dark:bg-white/[0.04]">
              <span className="truncate text-[11px] text-muted">今日专注时长</span>
              <span className="flex items-baseline gap-1">
                <span className="font-mono text-[22px] leading-none font-semibold tracking-[-0.01em] text-ink tabular-nums">
                  {todayFocusMin}
                </span>
                <span className="text-[10.5px] text-faint">分钟</span>
              </span>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-[#F6F7F9] px-4 py-3 dark:bg-white/[0.04]">
              <span className="truncate text-[11px] text-muted">本月番茄</span>
              <span className="flex items-baseline gap-1">
                <span className="font-mono text-[22px] leading-none font-semibold tracking-[-0.01em] text-ink tabular-nums">
                  {monthCount}
                </span>
                <span className="text-[10.5px] text-faint">次</span>
              </span>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-[#F6F7F9] px-4 py-3 dark:bg-white/[0.04]">
              <span className="truncate text-[11px] text-muted">本月专注时长</span>
              <span className="flex items-baseline gap-1">
                <span className="font-mono text-[22px] leading-none font-semibold tracking-[-0.01em] text-ink tabular-nums">
                  {monthFocusMin}
                </span>
                <span className="text-[10.5px] text-faint">分钟</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2.5 flex shrink-0 items-center gap-2">
            <h2 className="m-0 text-[14px] font-semibold tracking-[0.01em] text-ink">专注记录</h2>
            <span className="text-[10.5px] text-faint tabular-nums">今日 {todayCount} 次</span>
            <span className="flex-1" />
            <button
              type="button"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-none bg-transparent p-0 text-muted transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.07]"
              title="在万年历查看整月热力图"
              aria-label="在万年历查看整月热力图"
              onClick={() => setActiveTab('calendar')}
            >
              <CalendarDays size={15} strokeWidth={1.9} />
            </button>
          </div>

          {todayRecords.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 rounded-2xl bg-[#FAFAFB] px-4 py-5 text-center dark:bg-white/[0.025]">
              <svg width="96" height="74" viewBox="0 0 96 74" fill="none" aria-hidden="true">
                <rect
                  x="16"
                  y="10"
                  width="64"
                  height="54"
                  rx="14"
                  className="fill-white dark:fill-white/[0.05]"
                />
                <rect x="27" y="24" width="28" height="5" rx="2.5" className="fill-accent/20 dark:fill-white/[0.14]" />
                <rect x="27" y="35" width="40" height="5" rx="2.5" className="fill-accent/12 dark:fill-white/[0.09]" />
                <circle cx="32" cy="50" r="6" className="fill-[#1F9D6D]/20" />
                <circle cx="32" cy="50" r="2.2" className="fill-[#1F9D6D]" />
                <circle cx="70" cy="48" r="13" className="fill-accent" />
                <path
                  d="M70 41v7l4.5 3"
                  className="stroke-white"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="m-0 text-[12.5px] font-medium text-muted">还没有专注记录</p>
              <p className="m-0 text-[11px] leading-[1.6] text-faint">
                点击「开始」，完成第一轮专注后会记录在这里
              </p>
            </div>
          ) : (
            <ol className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1.5 overflow-y-auto p-0 pr-1">
              {todayRecords.map((rec, idx) => (
                <li
                  key={rec.id}
                  className="flex shrink-0 animate-card-in items-center gap-2.5 rounded-xl bg-[#F6F7F9] px-3 py-2.5 dark:bg-white/[0.04]"
                >
                  <span
                    className="w-[18px] shrink-0 font-mono text-[10px] font-semibold text-faint tabular-nums"
                    aria-hidden="true"
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                  <span className="shrink-0 font-mono text-[11.5px] font-semibold text-accent tabular-nums">
                    {formatTimeClock(rec.completedAt)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink" title={rec.tag}>
                    {rec.tag}
                  </span>
                  <span className="shrink-0 text-[10.5px] whitespace-nowrap text-muted tabular-nums">
                    {rec.durationMin} 分钟
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
        </section>
      )}
    </div>
  )
}
