import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { buildMonthGrid } from '../../services/calendarEngine'
import { doesCountdownHitDate, formatIntervalSummary, getMonthKey, getTodayKey } from '../../utils/date'
import type { CalendarCell } from '../../types/riji'
import DayDetailPanel from './DayDetailPanel'
import './CalendarView.css'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const
const YEARS: number[] = Array.from({ length: 199 }, (_, i) => 1901 + i)
const MONTHS: number[] = Array.from({ length: 12 }, (_, i) => i + 1)
const HEAT_TITLES = ['1 次番茄', '2 次番茄', '3-4 次番茄', '5+ 次番茄'] as const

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
    <div className="calendar-view">
      <section className="calendar-main" aria-label="月历">
        <div className="cal-toolbar">
          <div className="cal-toolbar__nav">
            <button
              type="button"
              className="cal-icon-btn"
              onClick={goPrevMonth}
              title="上一月"
              aria-label="上一月"
              disabled={viewYear <= 1901 && viewMonth === 1}
            >
              <ChevronLeft size={16} />
            </button>
            <div className="cal-month-picker">
              <select
                className="cal-select"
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
                className="cal-select"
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
              className="cal-icon-btn"
              onClick={goNextMonth}
              title="下一月"
              aria-label="下一月"
              disabled={viewYear >= 2099 && viewMonth === 12}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="cal-toolbar__right">
            <div className="cal-toolbar__actions">
              <button
                type="button"
                className={`cal-chip-btn${todayEmphasis ? ' is-accent' : ''}`}
                onClick={goToToday}
                title="回到今天"
              >
                今天
              </button>
              <button
                type="button"
                className={`cal-chip-btn${intervalMode ? ' is-active' : ''}`}
                onClick={toggleIntervalMode}
                aria-pressed={intervalMode}
                title="依次点选两个日期计算间隔"
              >
                算间隔
              </button>
            </div>
            <div className="cal-legend" aria-label="专注热力图图例">
              <span>少</span>
              {HEAT_TITLES.map((tip, idx) => (
                <i
                  key={tip}
                  className={`cal-legend__sq cal-legend__sq--${idx + 1}`}
                  title={tip}
                  aria-label={tip}
                />
              ))}
              <span>多</span>
            </div>
          </div>
        </div>

        <div className="cal-weekdays" aria-hidden="true">
          {WEEKDAY_LABELS.map((label, idx) => (
            <span key={label} className={`cal-weekday${idx >= 5 ? ' is-weekend' : ''}`}>
              {label}
            </span>
          ))}
        </div>

        <div className="calendar-grid" role="grid" aria-label={`${viewYear}年${viewMonth}月`}>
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
              intervalMode &&
              (cell.dateKey === intervalStart || cell.dateKey === intervalEnd)

            const classes = ['cal-cell']
            if (!cell.isCurrentMonth) classes.push('is-outside')
            if (cell.isWeekend) classes.push('is-weekend')
            if (cell.isToday) classes.push('is-today')
            if (cell.dateKey === selectedDateKey) classes.push('is-selected')
            if (inRange) classes.push('is-range-hit')
            if (isRangeEnd) classes.push('is-range-end')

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

            return (
              <button
                key={cell.dateKey}
                type="button"
                role="gridcell"
                className={classes.join(' ')}
                data-heat={level}
                aria-selected={cell.dateKey === selectedDateKey}
                title={titleParts.join(' · ')}
                onClick={() => handleCellClick(cell)}
              >
                <span className="cal-cell__top">
                  <span className="cal-cell__day">{cell.day}</span>
                  <span className="cal-cell__badges">
                    {cell.holidayBadge && (
                      <span
                        className={`cal-badge ${
                          cell.holidayBadge === '休' ? 'cal-badge--rest' : 'cal-badge--work'
                        }`}
                        title={cell.holidayName || cell.holidayBadge}
                      >
                        {cell.holidayBadge}
                      </span>
                    )}
                    {hitCountdowns.length > 0 && (
                      <span
                        className="cal-cell__flag"
                        title={`倒数日：${hitCountdowns.map((cd) => cd.title).join('、')}`}
                      >
                        <Flag size={9} strokeWidth={2.4} />
                      </span>
                    )}
                  </span>
                </span>
                <span className={`cal-cell__lunar is-${cell.lunarKind}`}>{cell.lunarText}</span>
                <span className="cal-cell__marks">
                  {emojiMark && <span className="cal-cell__emoji">{emojiMark.emoji}</span>}
                  {dotMarks.map((m) => (
                    <i
                      key={m.id}
                      className="cal-cell__dot"
                      style={{ backgroundColor: m.color || 'var(--accent-primary)' }}
                    />
                  ))}
                  {overflow > 0 && <span className="cal-cell__more">+{overflow}</span>}
                </span>
              </button>
            )
          })}
        </div>

        {intervalMode && (
          <div className="cal-interval-bar" role="status">
            <span className="cal-interval-bar__text">
              {intervalSummary ? intervalSummary.text : '请依次点击两个日期计算间隔'}
            </span>
            {intervalStart && (
              <button
                type="button"
                className="cal-interval-bar__btn"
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
