import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, WheelEvent } from 'react'
import {
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Plus,
  Timer,
  X
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { buildMonthGrid } from '../../services/calendarEngine'
import {
  doesCountdownHitDate,
  formatDateKey,
  formatIntervalSummary,
  getMonthKey,
  getTodayKey,
  pad2,
  parseDateKey
} from '../../utils/date'
import type { CalendarCell } from '../../types/riji'
import DayDetailPanel from './DayDetailPanel'
import DayHoverCard from './DayHoverCard'
import DayView from './DayView'
import WheelDatePicker from './WheelDatePicker'
import type { CalendarGranularity } from './WheelDatePicker'
import YearView from './YearView'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const
const HEAT_TITLES = ['1 次番茄', '2 次番茄', '3-4 次番茄', '5+ 次番茄'] as const
const HEAT_SWATCH = ['bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4'] as const
const MIN_YEAR = 1901
const MAX_YEAR = 2099
const HOVER_DELAY_MS = 180
const SINGLE_CLICK_DELAY_MS = 220
const CONTEXT_MENU_WIDTH = 164
const CONTEXT_MENU_HEIGHT = 164

interface AnchorRect {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

interface HoverPreviewState {
  dateKey: string
  anchorRect: AnchorRect
}

interface ContextMenuState {
  dateKey: string
  x: number
  y: number
}

const NAV_BTN =
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-none bg-transparent text-muted transition-colors hover:bg-black/[0.05] hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted dark:hover:bg-white/[0.07]'
const TITLE_BTN =
  'inline-flex h-7 max-w-[230px] min-w-0 items-center gap-1 rounded-lg border-none bg-transparent px-1.5 text-[14px] font-semibold tracking-[0.01em] whitespace-nowrap text-ink tabular-nums transition-colors hover:bg-black/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 dark:hover:bg-white/[0.06]'
const PILL_BTN =
  'inline-flex h-7 items-center justify-center rounded-full border-none px-3 text-[11.5px] whitespace-nowrap transition-colors'
const CONTEXT_ITEM =
  'flex h-8 w-full items-center gap-2 rounded-lg border-none bg-transparent px-2 text-left text-[12px] font-medium text-ink transition-colors hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:bg-accent-soft focus-visible:text-accent'
const GRANULARITIES: { value: CalendarGranularity; label: string }[] = [
  { value: 'year', label: '年' },
  { value: 'month', label: '月' },
  { value: 'day', label: '日' }
]

function heatLevel(count: number): number {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  if (count <= 4) return 3
  return 4
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable || target.closest('[contenteditable="true"]') !== null
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export default function CalendarView() {
  const {
    viewYear,
    viewMonth,
    setViewYearMonth,
    selectedDateKey,
    setSelectedDateKey,
    goToToday,
    marksByMonth,
    ensureMonthLoaded,
    pomodorosByMonth,
    countdowns,
    pomodoro,
    setActiveTab,
    startPomodoro,
    openQuickTodo,
    openQuickCountdown
  } = useApp()

  const [granularity, setGranularity] = useState<CalendarGranularity>('month')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [intervalMode, setIntervalMode] = useState(false)
  const [intervalStart, setIntervalStart] = useState<string | null>(null)
  const [intervalEnd, setIntervalEnd] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [todoFocusTick, setTodoFocusTick] = useState(0)
  const [slideState, setSlideState] = useState<{ seq: number; dir: 'next' | 'prev' | null }>({
    seq: 0,
    dir: null
  })
  const [hudText, setHudText] = useState<{ seq: number; text: string } | null>(null)
  const [hoverPreview, setHoverPreview] = useState<HoverPreviewState | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const slideSeqRef = useRef(0)
  const hudSeqRef = useRef(0)
  const hudTimerRef = useRef<number | null>(null)
  const hoverTimerRef = useRef<number | null>(null)
  const clickTimerRef = useRef<number | null>(null)
  const wheelAccumRef = useRef(0)
  const wheelLastTimeRef = useRef(0)
  const wheelCooldownUntilRef = useRef(0)

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    }
  }, [])

  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }

  const closeHover = () => {
    clearHoverTimer()
    setHoverPreview(null)
  }

  const closeContextMenu = () => setContextMenu(null)

  const openHoverPreview = (cell: CalendarCell, el: HTMLElement) => {
    clearHoverTimer()
    const rect = el.getBoundingClientRect()
    const anchorRect: AnchorRect = {
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height
    }
    const dateKey = cell.dateKey
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null
      setHoverPreview({ dateKey, anchorRect })
    }, HOVER_DELAY_MS)
  }

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current)
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current)
    }
  }, [])

  // 视图切换时收起悬停浮卡与右键菜单
  useEffect(() => {
    closeHover()
    setContextMenu(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth, granularity])

  const triggerMonthSlide = (dir: 'next' | 'prev', text: string) => {
    slideSeqRef.current += 1
    setSlideState({ seq: slideSeqRef.current, dir })
    hudSeqRef.current += 1
    setHudText({ seq: hudSeqRef.current, text })
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    hudTimerRef.current = window.setTimeout(() => setHudText(null), 750)
  }

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const todayKey = getTodayKey()
  const todayYear = Number(todayKey.slice(0, 4))
  const todayMonth = Number(todayKey.slice(5, 7))
  const todayEmphasis =
    granularity === 'year'
      ? viewYear !== todayYear
      : viewYear !== todayYear || viewMonth !== todayMonth || selectedDateKey !== todayKey
  const selectedDayNum = Number(selectedDateKey.slice(8, 10)) || 1
  const pickerDay = Math.min(selectedDayNum, daysInMonth(viewYear, viewMonth))

  // 确保 42 格涉及的所有月份（含跨月前后月）标记与热力数据均已加载
  useEffect(() => {
    if (granularity !== 'month') return
    const monthKeys = new Set<string>()
    for (const cell of cells) monthKeys.add(getMonthKey(cell.dateKey))
    monthKeys.forEach((mk) => ensureMonthLoaded(mk))
  }, [cells, ensureMonthLoaded, granularity])

  useEffect(() => {
    ensureMonthLoaded(getMonthKey(selectedDateKey))
  }, [selectedDateKey, ensureMonthLoaded])

  const rangeBounds = useMemo(() => {
    if (!intervalStart || !intervalEnd) return null
    return intervalStart <= intervalEnd
      ? { from: intervalStart, to: intervalEnd }
      : { from: intervalEnd, to: intervalStart }
  }, [intervalStart, intervalEnd])

  const intervalSummary = useMemo(() => {
    if (!intervalStart || !intervalEnd) return null
    return formatIntervalSummary(intervalStart, intervalEnd)
  }, [intervalStart, intervalEnd])

  const goPrevMonth = () => {
    let nextYear = viewYear
    let nextMonth = viewMonth - 1
    if (viewMonth === 1) {
      if (viewYear <= MIN_YEAR) return
      nextYear = viewYear - 1
      nextMonth = 12
    }
    setViewYearMonth(nextYear, nextMonth)
    triggerMonthSlide('prev', `${nextYear}年 ${nextMonth}月`)
  }

  const goNextMonth = () => {
    let nextYear = viewYear
    let nextMonth = viewMonth + 1
    if (viewMonth === 12) {
      if (viewYear >= MAX_YEAR) return
      nextYear = viewYear + 1
      nextMonth = 1
    }
    setViewYearMonth(nextYear, nextMonth)
    triggerMonthSlide('next', `${nextYear}年 ${nextMonth}月`)
  }

  const stepDay = (delta: number) => {
    const next = parseDateKey(selectedDateKey)
    next.setDate(next.getDate() + delta)
    const nextYear = next.getFullYear()
    if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) return
    setSelectedDateKey(formatDateKey(next))
    setViewYearMonth(nextYear, next.getMonth() + 1)
  }

  const goPrevPeriod = () => {
    if (granularity === 'year') {
      if (viewYear <= MIN_YEAR) return
      setViewYearMonth(viewYear - 1, viewMonth)
    } else if (granularity === 'day') {
      stepDay(-1)
    } else {
      goPrevMonth()
    }
  }

  const goNextPeriod = () => {
    if (granularity === 'year') {
      if (viewYear >= MAX_YEAR) return
      setViewYearMonth(viewYear + 1, viewMonth)
    } else if (granularity === 'day') {
      stepDay(1)
    } else {
      goNextMonth()
    }
  }

  const prevDisabled =
    granularity === 'year'
      ? viewYear <= MIN_YEAR
      : granularity === 'day'
        ? selectedDateKey <= `${MIN_YEAR}-01-01`
        : viewYear <= MIN_YEAR && viewMonth === 1
  const nextDisabled =
    granularity === 'year'
      ? viewYear >= MAX_YEAR
      : granularity === 'day'
        ? selectedDateKey >= `${MAX_YEAR}-12-31`
        : viewYear >= MAX_YEAR && viewMonth === 12
  const prevTitle =
    granularity === 'year' ? '上一年' : granularity === 'day' ? '前一天' : '上一月'
  const nextTitle =
    granularity === 'year' ? '下一年' : granularity === 'day' ? '后一天' : '下一月'

  const handleGranularity = (next: CalendarGranularity) => {
    if (next === granularity) return
    setPickerOpen(false)
    closeHover()
    setContextMenu(null)
    if (next === 'day') {
      const clampedDay = Math.min(
        Number(selectedDateKey.slice(8, 10)) || 1,
        daysInMonth(viewYear, viewMonth)
      )
      setSelectedDateKey(`${viewYear}-${pad2(viewMonth)}-${pad2(clampedDay)}`)
    }
    if (next !== 'month') {
      setIntervalMode(false)
      setIntervalStart(null)
      setIntervalEnd(null)
    }
    setGranularity(next)
  }

  const handlePickerSelect = (next: { year: number; month: number; day: number }) => {
    setViewYearMonth(next.year, next.month)
    setSlideState((prev) => (prev.dir === null ? prev : { seq: prev.seq, dir: null }))
    if (granularity === 'day') {
      setSelectedDateKey(`${next.year}-${pad2(next.month)}-${pad2(next.day)}`)
    }
  }

  const handleWheelYear = (delta: number) => {
    const nextYear = viewYear + delta
    if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) return
    setViewYearMonth(nextYear, viewMonth)
  }

  const handleWheel = (e: WheelEvent<HTMLElement>) => {
    closeHover()
    setContextMenu(null)
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
    const now = Date.now()
    if (now < wheelCooldownUntilRef.current) return
    const prevSign = Math.sign(wheelAccumRef.current)
    const curSign = Math.sign(e.deltaY)
    if (
      now - wheelLastTimeRef.current > 180 ||
      (prevSign !== 0 && curSign !== 0 && prevSign !== curSign)
    ) {
      wheelAccumRef.current = 0
    }
    wheelLastTimeRef.current = now
    wheelAccumRef.current += e.deltaY
    if (Math.abs(wheelAccumRef.current) >= 24) {
      if (wheelAccumRef.current > 0) {
        goNextMonth()
      } else {
        goPrevMonth()
      }
      wheelAccumRef.current = 0
      wheelCooldownUntilRef.current = now + 320
    }
  }

  const toggleIntervalMode = () => {
    setIntervalMode((prev) => {
      const next = !prev
      if (!next) {
        setIntervalStart(null)
        setIntervalEnd(null)
      }
      return next
    })
  }

  const clearInterval = () => {
    setIntervalStart(null)
    setIntervalEnd(null)
  }

  const handleCellClick = (cell: CalendarCell) => {
    closeHover()
    setContextMenu(null)
    if (intervalMode) {
      if (!intervalStart || intervalEnd) {
        setIntervalStart(cell.dateKey)
        setIntervalEnd(null)
      } else {
        setIntervalEnd(cell.dateKey)
      }
      return
    }
    if (cell.year < MIN_YEAR || cell.year > MAX_YEAR) return
    setSelectedDateKey(cell.dateKey)
    if (!cell.isCurrentMonth) setViewYearMonth(cell.year, cell.month)
    if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current)
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null
      setDetailOpen(true)
      setTodoFocusTick((n) => n + 1)
    }, SINGLE_CLICK_DELAY_MS)
  }

  const handleCellDoubleClick = (cell: CalendarCell) => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current)
      clickTimerRef.current = null
    }
    closeHover()
    setContextMenu(null)
    setDetailOpen(false)
    if (!intervalMode) openQuickTodo(cell.dateKey)
  }

  const handleCellContextMenu = (e: ReactMouseEvent<HTMLButtonElement>, cell: CalendarCell) => {
    e.preventDefault()
    e.stopPropagation()
    closeHover()
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current)
      clickTimerRef.current = null
    }
    const margin = 8
    const x = Math.max(
      margin,
      Math.min(e.clientX, window.innerWidth - CONTEXT_MENU_WIDTH - margin)
    )
    const y = Math.max(
      margin,
      Math.min(e.clientY, window.innerHeight - CONTEXT_MENU_HEIGHT - margin)
    )
    setContextMenu({ dateKey: cell.dateKey, x, y })
  }

  const handleMenuQuickTodo = () => {
    if (!contextMenu) return
    const dateKey = contextMenu.dateKey
    closeContextMenu()
    closeHover()
    setSelectedDateKey(dateKey)
    openQuickTodo(dateKey)
  }

  const handleMenuCountdown = () => {
    if (!contextMenu) return
    const dateKey = contextMenu.dateKey
    closeContextMenu()
    closeHover()
    setSelectedDateKey(dateKey)
    openQuickCountdown(dateKey)
  }

  const handleMenuInterval = () => {
    if (!contextMenu) return
    const dateKey = contextMenu.dateKey
    closeContextMenu()
    closeHover()
    const d = parseDateKey(dateKey)
    setSelectedDateKey(dateKey)
    setGranularity('month')
    setViewYearMonth(d.getFullYear(), d.getMonth() + 1)
    setIntervalMode(true)
    setIntervalStart(todayKey)
    setIntervalEnd(dateKey)
  }

  const handleMenuPomodoro = () => {
    closeContextMenu()
    closeHover()
    setActiveTab('pomodoro')
    if (pomodoro.status === 'idle') startPomodoro()
  }

  const handleYearPickMonth = (year: number, month: number) => {
    setViewYearMonth(year, month)
    setGranularity('month')
  }

  const handleYearPickDate = (dateKey: string) => {
    const d = parseDateKey(dateKey)
    setSelectedDateKey(dateKey)
    setViewYearMonth(d.getFullYear(), d.getMonth() + 1)
    setGranularity('month')
    setDetailOpen(true)
    setTodoFocusTick((n) => n + 1)
  }

  const handleDayChangeDate = (nextKey: string) => {
    const d = parseDateKey(nextKey)
    if (d.getFullYear() < MIN_YEAR || d.getFullYear() > MAX_YEAR) return
    setSelectedDateKey(nextKey)
    setViewYearMonth(d.getFullYear(), d.getMonth() + 1)
  }

  // 非输入态键盘漫游：方向键移日期、PageUp/PageDown 切周期、T 回今天、Esc 依次关菜单 / 选择器 / 退出算间隔 / 关详情
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (pickerOpen) {
          setPickerOpen(false)
        } else if (intervalMode) {
          setIntervalMode(false)
          setIntervalStart(null)
          setIntervalEnd(null)
        } else if (detailOpen) {
          setDetailOpen(false)
        }
        closeHover()
        return
      }
      if (contextMenu) return
      if (pickerOpen) return
      if (detailOpen) return
      if (document.querySelector('[aria-modal="true"]')) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        const delta =
          e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -7 : 7
        const next = parseDateKey(selectedDateKey)
        next.setDate(next.getDate() + delta)
        const nextYear = next.getFullYear()
        if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) return
        const nextKey = formatDateKey(next)
        setSelectedDateKey(nextKey)
        const nextMonth = next.getMonth() + 1
        if (nextYear !== viewYear || nextMonth !== viewMonth) {
          setViewYearMonth(nextYear, nextMonth)
        }
        return
      }
      if (e.key === 'PageUp') {
        e.preventDefault()
        goPrevPeriod()
        return
      }
      if (e.key === 'PageDown') {
        e.preventDefault()
        goNextPeriod()
        return
      }
      if ((e.key === 't' || e.key === 'T') && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        goToToday()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    pickerOpen,
    granularity,
    intervalMode,
    detailOpen,
    contextMenu,
    selectedDateKey,
    viewYear,
    viewMonth,
    setSelectedDateKey,
    setViewYearMonth,
    goToToday
  ])

  const titleText =
    granularity === 'year'
      ? `${viewYear}年`
      : granularity === 'month'
        ? `${viewYear}年 ${viewMonth}月`
        : `${viewYear}年 ${viewMonth}月 ${selectedDayNum}日`

  const topBar = (
    <div className="flex h-11 shrink-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-0.5">
        <button
          type="button"
          className={NAV_BTN}
          onClick={goPrevPeriod}
          title={prevTitle}
          aria-label={prevTitle}
          disabled={prevDisabled}
        >
          <ChevronLeft size={16} />
        </button>
        <div className="relative inline-flex min-w-0 items-center" data-wheel-picker-anchor>
          <button
            type="button"
            className={TITLE_BTN}
            onClick={() => setPickerOpen((prev) => !prev)}
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
            title="点击打开滚轮日期选择器"
          >
            <span className="truncate">{titleText}</span>
            <ChevronDown
              size={13}
              className={`shrink-0 text-faint transition-transform ${
                pickerOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          <WheelDatePicker
            open={pickerOpen}
            mode={granularity}
            year={viewYear}
            month={viewMonth}
            day={pickerDay}
            onSelect={handlePickerSelect}
            onJumpToday={goToToday}
            onClose={() => setPickerOpen(false)}
          />
        </div>
        <button
          type="button"
          className={NAV_BTN}
          onClick={goNextPeriod}
          title={nextTitle}
          aria-label={nextTitle}
          disabled={nextDisabled}
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div
        className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#F2F3F5] p-0.5 dark:bg-white/[0.06]"
        role="tablist"
        aria-label="日历视图粒度"
      >
        {GRANULARITIES.map((item) => {
          const active = granularity === item.value
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              className={`inline-flex h-[26px] min-w-[34px] items-center justify-center rounded-[7px] border-none px-2.5 text-[11.5px] whitespace-nowrap transition-colors ${
                active
                  ? 'bg-white font-semibold text-ink shadow-[0_1px_2px_rgba(15,23,42,0.12)] dark:bg-white/[0.14]'
                  : 'bg-transparent font-medium text-muted hover:text-ink'
              }`}
              title={`${item.label}视图`}
              onClick={() => handleGranularity(item.value)}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <button
          type="button"
          className={`${PILL_BTN} ${
            todayEmphasis
              ? 'bg-accent font-medium text-white shadow-sm hover:bg-accent-hover'
              : 'bg-[#F3F4F7] font-medium text-muted hover:text-ink dark:bg-white/[0.06]'
          }`}
          onClick={goToToday}
          title="回到今天"
        >
          今天
        </button>
        {granularity === 'month' && (
          <>
            <button
              type="button"
              className={`${PILL_BTN} ${
                intervalMode
                  ? 'bg-accent-soft font-semibold text-accent ring-1 ring-accent/30'
                  : 'bg-[#F3F4F7] font-medium text-muted hover:text-ink dark:bg-white/[0.06]'
              }`}
              onClick={toggleIntervalMode}
              aria-pressed={intervalMode}
              title="依次点选两个日期计算间隔"
            >
              算间隔
            </button>
            <div
              className="inline-flex items-center gap-1 text-[10.5px] whitespace-nowrap text-faint select-none"
              aria-label="专注热力图图例"
            >
              <span>少</span>
              {HEAT_TITLES.map((tip, idx) => (
                <i
                  key={tip}
                  className={`inline-block size-[9px] rounded-[3px] ${HEAT_SWATCH[idx]}`}
                  title={tip}
                  aria-label={tip}
                />
              ))}
              <span>多</span>
            </div>
          </>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-full min-h-0 w-full bg-white dark:bg-[#161920]" aria-label="万年历">
      <section
        className="flex min-h-0 min-w-0 flex-1 flex-col px-5 pt-2.5 pb-3"
        aria-label={granularity === 'month' ? '月历' : granularity === 'year' ? '年历' : '单日视图'}
        onWheel={granularity === 'month' ? handleWheel : undefined}
      >
        {topBar}

        {granularity === 'month' ? (
          <>
            <div className="grid shrink-0 grid-cols-7 gap-1 pt-1.5 pb-1" aria-hidden="true">
              {WEEKDAY_LABELS.map((label, idx) => (
                <span
                  key={label}
                  className={`text-center text-[11px] font-medium tracking-[0.04em] select-none ${
                    idx >= 5 ? 'text-muted' : 'text-faint'
                  }`}
                >
                  {label}
                </span>
              ))}
            </div>

            <div
              key={`${viewYear}-${viewMonth}-${slideState.seq}`}
              className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${
                slideState.dir === 'next'
                  ? 'animate-slide-next'
                  : slideState.dir === 'prev'
                    ? 'animate-slide-prev'
                    : ''
              }`}
            >
              <div
                className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 gap-1"
                role="grid"
                aria-label={`${viewYear}年${viewMonth}月`}
              >
                {cells.map((cell) => {
                  const monthKey = getMonthKey(cell.dateKey)
                  const marks = marksByMonth[monthKey]?.[cell.dateKey] ?? []
                  const pomoCount = pomodorosByMonth[monthKey]?.[cell.dateKey]?.length ?? 0
                  const level = heatLevel(pomoCount)
                  const hitCountdowns = countdowns.filter((cd) =>
                    doesCountdownHitDate(cd, cell.dateKey)
                  )

                  const sortedMarks = [...marks].sort(
                    (a, b) => Number(a.done === true) - Number(b.done === true)
                  )
                  const firstMark = sortedMarks[0] ?? null
                  const extraCount = marks.length > 1 ? marks.length - 1 : 0

                  const inRange =
                    rangeBounds !== null &&
                    cell.dateKey >= rangeBounds.from &&
                    cell.dateKey <= rangeBounds.to
                  const isRangeEnd =
                    intervalMode && (cell.dateKey === intervalStart || cell.dateKey === intervalEnd)
                  const isSelected = cell.dateKey === selectedDateKey

                  const cellClasses = [
                    'flex min-h-0 min-w-0 flex-col items-stretch justify-between gap-px overflow-hidden rounded-xl px-[5px] py-1.5 text-left text-ink outline-none transition-[background-color,box-shadow,color] focus-visible:ring-2 focus-visible:ring-accent/40 max-[860px]:px-1 max-[860px]:py-1'
                  ]
                  if (!cell.isCurrentMonth) cellClasses.push('opacity-35')
                  if (isSelected) {
                    cellClasses.push('bg-accent-soft inset-ring-1 inset-ring-accent')
                  } else {
                    if (inRange) {
                      cellClasses.push(
                        'bg-accent-soft inset-ring-accent',
                        isRangeEnd ? 'inset-ring-2' : 'inset-ring-1'
                      )
                    }
                    cellClasses.push('hover:bg-black/[0.035] dark:hover:bg-white/[0.05]')
                  }

                  const titleParts = [cell.dateKey]
                  if (hitCountdowns.length > 0) {
                    titleParts.push(`倒数日：${hitCountdowns.map((cd) => cd.title).join('、')}`)
                  }
                  if (marks.length > 0) {
                    titleParts.push(`标记：${marks.map((m) => m.title).join('、')}`)
                  }
                  if (pomoCount > 0) {
                    titleParts.push(`番茄专注 ${pomoCount} 次`)
                  }

                  const dayTone = cell.isToday
                    ? 'bg-accent font-semibold text-white shadow-sm shadow-accent/30'
                    : `${cell.isWeekend ? 'text-[#E0685A] dark:text-[#F08375]' : 'text-ink'} ${
                        cell.isCurrentMonth ? 'font-semibold' : 'font-medium'
                      }`

                  const lunarTone =
                    cell.lunarKind === 'festival'
                      ? 'font-medium text-rest'
                      : cell.lunarKind === 'solarTerm'
                        ? 'font-medium text-accent'
                        : 'text-muted'

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      role="gridcell"
                      className={cellClasses.join(' ')}
                      data-heat={level}
                      aria-selected={isSelected}
                      title={titleParts.join(' · ')}
                      onClick={() => handleCellClick(cell)}
                      onDoubleClick={(e) => {
                        e.stopPropagation()
                        handleCellDoubleClick(cell)
                      }}
                      onContextMenu={(e) => handleCellContextMenu(e, cell)}
                      onMouseEnter={(e) => {
                        if (intervalMode) return
                        openHoverPreview(cell, e.currentTarget)
                      }}
                      onMouseLeave={closeHover}
                    >
                      <span className="flex min-w-0 items-center justify-between gap-0.5">
                        <span
                          className={`inline-flex h-[21px] min-w-[21px] shrink-0 items-center justify-center rounded-full px-0.5 text-[12.5px] leading-none tabular-nums ${dayTone}`}
                        >
                          {cell.day}
                        </span>
                        <span className="inline-flex min-w-0 shrink-0 items-center gap-0.5">
                          {cell.holidayBadge && (
                            <span
                              className={`inline-flex h-[14px] min-w-[14px] shrink-0 items-center justify-center rounded-[4px] px-[3px] text-[8.5px] leading-none font-bold whitespace-nowrap ${
                                cell.holidayBadge === '休'
                                  ? 'bg-rest-soft text-rest'
                                  : 'bg-work-soft text-work'
                              }`}
                              title={cell.holidayName || cell.holidayBadge}
                            >
                              {cell.holidayBadge}
                            </span>
                          )}
                          {hitCountdowns.length > 0 && (
                            <span
                              className="inline-flex shrink-0 items-center justify-center text-work"
                              title={`倒数日：${hitCountdowns.map((cd) => cd.title).join('、')}`}
                            >
                              <Flag size={9} strokeWidth={2.4} />
                            </span>
                          )}
                        </span>
                      </span>
                      <span className={`truncate text-[10.5px] leading-[1.3] ${lunarTone}`}>
                        {cell.lunarText}
                      </span>
                      <span className="flex h-[18px] min-w-0 shrink-0 items-center gap-1 overflow-hidden">
                        {firstMark && (
                          <span className="flex min-w-0 flex-1 items-center gap-1 rounded-[5px] bg-black/[0.035] px-1 py-px dark:bg-white/[0.05]">
                            {firstMark.emoji ? (
                              <span
                                className={`shrink-0 text-[10px] leading-none ${
                                  firstMark.done === true ? 'opacity-50' : ''
                                }`}
                              >
                                {firstMark.emoji}
                              </span>
                            ) : (
                              <i
                                className={`inline-block size-[5px] shrink-0 rounded-full ${
                                  firstMark.done === true ? 'opacity-50' : ''
                                }`}
                                style={{
                                  backgroundColor: firstMark.color || 'var(--color-accent)'
                                }}
                              />
                            )}
                            <span
                              className={`min-w-0 flex-1 truncate text-[10px] leading-[1.35] ${
                                firstMark.done === true
                                  ? 'text-faint line-through opacity-50'
                                  : 'text-ink'
                              }`}
                            >
                              {firstMark.title}
                            </span>
                          </span>
                        )}
                        {extraCount > 0 && (
                          <span className="shrink-0 rounded-full bg-accent-soft px-1.5 text-[9.5px] leading-[15px] font-semibold text-accent tabular-nums">
                            +{extraCount}
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
              {hudText && (
                <div
                  key={hudText.seq}
                  className="animate-month-hud pointer-events-none absolute top-1/2 left-1/2 z-30 rounded-2xl border border-black/[0.08] bg-white/90 px-5 py-2.5 text-[18px] font-semibold tracking-wide text-ink shadow-xl backdrop-blur-md tabular-nums dark:border-white/[0.1] dark:bg-[#1E222B]/90"
                >
                  {hudText.text}
                </div>
              )}
            </div>

            {intervalMode && (
              <div
                className="mt-1.5 flex min-h-[32px] shrink-0 animate-banner-in items-center justify-between gap-2 rounded-xl bg-[#F6F7F9] px-3 py-1.5 text-[11.5px] text-muted dark:bg-white/[0.04]"
                role="status"
              >
                <span className="min-w-0 truncate tabular-nums">
                  {intervalSummary ? intervalSummary.text : '请依次点击两个日期计算间隔'}
                </span>
                {intervalStart && (
                  <button
                    type="button"
                    className="inline-flex h-[24px] shrink-0 items-center gap-[3px] rounded-full border-none bg-white px-2.5 text-[11px] font-medium whitespace-nowrap text-muted transition-colors hover:text-ink dark:bg-white/[0.08]"
                    onClick={clearInterval}
                    title="清除已选日期"
                  >
                    <X size={11} />
                    清除
                  </button>
                )}
              </div>
            )}
          </>
        ) : granularity === 'year' ? (
          <YearView
            year={viewYear}
            selectedDateKey={selectedDateKey}
            onPickMonth={handleYearPickMonth}
            onPickDate={handleYearPickDate}
            onWheelYear={handleWheelYear}
          />
        ) : (
          <DayView dateKey={selectedDateKey} onChangeDate={handleDayChangeDate} />
        )}
      </section>

      {hoverPreview && (
        <DayHoverCard dateKey={hoverPreview.dateKey} anchorRect={hoverPreview.anchorRect} />
      )}

      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onMouseDown={closeContextMenu}
            onContextMenu={(e) => {
              e.preventDefault()
              closeContextMenu()
            }}
            onWheel={closeContextMenu}
          />
          <div
            className="fixed z-50 w-[164px] animate-fade-in overflow-hidden rounded-xl border border-black/[0.08] bg-white/95 p-1 shadow-xl backdrop-blur-md dark:border-white/[0.1] dark:bg-[#1E222B]/95"
            role="menu"
            aria-label="日期快捷操作"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button type="button" role="menuitem" className={CONTEXT_ITEM} onClick={handleMenuQuickTodo}>
              <Plus size={13} />
              快速记待办
            </button>
            <button type="button" role="menuitem" className={CONTEXT_ITEM} onClick={handleMenuCountdown}>
              <Flag size={13} />
              设为倒数纪念日
            </button>
            <button type="button" role="menuitem" className={CONTEXT_ITEM} onClick={handleMenuInterval}>
              <Calculator size={13} />
              计算距今天数
            </button>
            <button type="button" role="menuitem" className={CONTEXT_ITEM} onClick={handleMenuPomodoro}>
              <Timer size={13} />
              开启番茄专注
            </button>
          </div>
        </>
      )}

      <DayDetailPanel
        open={detailOpen}
        focusTick={todoFocusTick}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  )
}
