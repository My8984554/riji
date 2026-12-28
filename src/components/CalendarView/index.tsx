import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { buildMonthGrid } from '../../services/calendarEngine'
import { doesCountdownHitDate, formatIntervalSummary, getMonthKey, getTodayKey } from '../../utils/date'
import type { CalendarCell } from '../../types/riji'
import DayDetailPanel from './DayDetailPanel'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const
const YEARS: number[] = Array.from({ length: 199 }, (_, i) => 1901 + i)
const MONTHS: number[] = Array.from({ length: 12 }, (_, i) => i + 1)
const HEAT_TITLES = ['1 次番茄', '2 次番茄', '3-4 次番茄', '5+ 次番茄'] as const
const HEAT_SWATCH = ['bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4'] as const

const NAV_BTN =
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-none bg-transparent text-muted transition-colors hover:bg-black/[0.05] hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted dark:hover:bg-white/[0.07]'
const SELECT_CLASS =
  'h-7 cursor-pointer rounded-lg border-none bg-transparent px-1 text-[14px] font-semibold tracking-[0.01em] text-ink tabular-nums transition-colors hover:bg-black/[0.04] focus:outline-none dark:hover:bg-white/[0.06] [&>option]:bg-elevated [&>option]:text-ink'
const PILL_BTN =
  'inline-flex h-7 items-center justify-center rounded-full border-none px-3 text-[11.5px] whitespace-nowrap transition-colors'

function heatLevel(count: number): number {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  if (count <= 4) return 3
  return 4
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
    countdowns
  } = useApp()

  const [intervalMode, setIntervalMode] = useState(false)
  const [intervalStart, setIntervalStart] = useState<string | null>(null)
  const [intervalEnd, setIntervalEnd] = useState<string | null>(null)

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const todayKey = getTodayKey()
  const todayYear = Number(todayKey.slice(0, 4))
  const todayMonth = Number(todayKey.slice(5, 7))
  const todayEmphasis = viewYear !== todayYear || viewMonth !== todayMonth || selectedDateKey !== todayKey

  // 确保 42 格涉及的所有月份（含跨月前后月）标记与热力数据均已加载
  useEffect(() => {
    const monthKeys = new Set<string>()
    for (const cell of cells) monthKeys.add(getMonthKey(cell.dateKey))
    monthKeys.forEach((mk) => ensureMonthLoaded(mk))
  }, [cells, ensureMonthLoaded])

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
    if (viewMonth === 1) {
      if (viewYear <= 1901) return
      setViewYearMonth(viewYear - 1, 12)
    } else {
      setViewYearMonth(viewYear, viewMonth - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 12) {
      if (viewYear >= 2099) return
      setViewYearMonth(viewYear + 1, 1)
    } else {
      setViewYearMonth(viewYear, viewMonth + 1)
    }
  }

  const handleSelectYear = (year: number) => {
    setViewYearMonth(year, viewMonth)
  }

  const handleSelectMonth = (month: number) => {
    setViewYearMonth(viewYear, month)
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
    if (intervalMode) {
      if (!intervalStart || intervalEnd) {
        setIntervalStart(cell.dateKey)
        setIntervalEnd(null)
      } else {
        setIntervalEnd(cell.dateKey)
      }
      return
    }
    setSelectedDateKey(cell.dateKey)
    if (!cell.isCurrentMonth) setViewYearMonth(cell.year, cell.month)
  }

  return (
    <div className="flex h-full min-h-0 w-full bg-white dark:bg-[#161920]" aria-label="万年历">
      <section
        className="flex min-h-0 min-w-0 flex-[0.63] flex-col px-5 pt-2.5 pb-3"
        aria-label="月历"
      >
        <div className="flex min-h-[32px] shrink-0 items-center gap-2">
          <div className="flex min-w-0 items-center gap-0.5">
            <button
              type="button"
              className={NAV_BTN}
              onClick={goPrevMonth}
              title="上一月"
              aria-label="上一月"
              disabled={viewYear <= 1901 && viewMonth === 1}
            >
              <ChevronLeft size={16} />
            </button>
            <div className="flex min-w-0 items-center gap-0.5">
              <select
                className={SELECT_CLASS}
                aria-label="选择年份"
                value={viewYear}
                onChange={(e) => handleSelectYear(Number(e.target.value))}
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}年
                  </option>
                ))}
              </select>
              <select
                className={SELECT_CLASS}
                aria-label="选择月份"
                value={viewMonth}
                onChange={(e) => handleSelectMonth(Number(e.target.value))}
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}月
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className={NAV_BTN}
              onClick={goNextMonth}
              title="下一月"
              aria-label="下一月"
              disabled={viewYear >= 2099 && viewMonth === 12}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={`${PILL_BTN} ${
                  todayEmphasis
                    ? 'bg-[#4772FA] font-medium text-white shadow-sm hover:bg-[#3A63E8]'
                    : 'bg-[#F3F4F7] font-medium text-muted hover:text-ink dark:bg-white/[0.06]'
                }`}
                onClick={goToToday}
                title="回到今天"
              >
                今天
              </button>
              <button
                type="button"
                className={`${PILL_BTN} ${
                  intervalMode
                    ? 'bg-[#4772FA]/10 font-semibold text-[#4772FA] ring-1 ring-[#4772FA]/30'
                    : 'bg-[#F3F4F7] font-medium text-muted hover:text-ink dark:bg-white/[0.06]'
                }`}
                onClick={toggleIntervalMode}
                aria-pressed={intervalMode}
                title="依次点选两个日期计算间隔"
              >
                算间隔
              </button>
            </div>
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
          </div>
        </div>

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
          className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 gap-1"
          role="grid"
          aria-label={`${viewYear}年${viewMonth}月`}
        >
          {cells.map((cell) => {
            const monthKey = getMonthKey(cell.dateKey)
            const marks = marksByMonth[monthKey]?.[cell.dateKey] ?? []
            const pomoCount = pomodorosByMonth[monthKey]?.[cell.dateKey]?.length ?? 0
            const level = heatLevel(pomoCount)
            const hitCountdowns = countdowns.filter((cd) => doesCountdownHitDate(cd, cell.dateKey))

            const emojiMark = marks.find((m) => Boolean(m.emoji))
            const dotCapacity = emojiMark ? 2 : 3
            const dotMarks = marks.filter((m) => m !== emojiMark).slice(0, dotCapacity)
            const overflow = marks.length > 3 ? marks.length - 3 : 0

            const inRange =
              rangeBounds !== null && cell.dateKey >= rangeBounds.from && cell.dateKey <= rangeBounds.to
            const isRangeEnd =
              intervalMode && (cell.dateKey === intervalStart || cell.dateKey === intervalEnd)
            const isSelected = cell.dateKey === selectedDateKey

            const cellClasses = [
              'flex min-h-0 min-w-0 flex-col items-stretch justify-between gap-px overflow-hidden rounded-xl px-[5px] py-1.5 text-left text-ink transition-[background-color,box-shadow,color] max-[860px]:px-1 max-[860px]:py-1'
            ]
            if (!cell.isCurrentMonth) cellClasses.push('opacity-35')
            if (isSelected) {
              cellClasses.push('bg-[#4772FA]/[0.08] inset-ring-1 inset-ring-[#4772FA]')
            } else {
              if (inRange) {
                cellClasses.push(
                  'bg-[#4772FA]/[0.08] inset-ring-[#4772FA]',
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
              ? 'bg-[#4772FA] font-semibold text-white shadow-[0_1px_6px_rgba(71,114,250,0.28)]'
              : `${cell.isWeekend ? 'text-[#E0685A] dark:text-[#F08375]' : 'text-ink'} ${
                  cell.isCurrentMonth ? 'font-semibold' : 'font-medium'
                }`

            const lunarTone =
              cell.lunarKind === 'festival'
                ? 'font-medium text-rest'
                : cell.lunarKind === 'solarTerm'
                  ? 'font-medium text-[#4772FA]'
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
                <span className="flex h-[13px] min-w-0 items-center gap-[3px] overflow-hidden">
                  {emojiMark && <span className="shrink-0 text-[11px] leading-none">{emojiMark.emoji}</span>}
                  {dotMarks.map((m) => (
                    <i
                      key={m.id}
                      className="inline-block size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: m.color || 'var(--color-accent)' }}
                    />
                  ))}
                  {overflow > 0 && (
                    <span className="shrink-0 text-[9.5px] leading-none font-semibold text-faint tabular-nums">
                      +{overflow}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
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
      </section>

      <DayDetailPanel />
    </div>
  )
}
