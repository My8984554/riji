import { useEffect, useMemo, useRef, useState } from 'react'
import type { WheelEvent } from 'react'
import { useApp } from '../../context/AppContext'
import { doesCountdownHitDate, getTodayKey, pad2 } from '../../utils/date'

interface YearViewProps {
  year: number
  selectedDateKey: string
  onPickMonth: (year: number, month: number) => void
  onPickDate: (dateKey: string) => void
  onWheelYear?: (delta: number) => void
}

const WEEKDAY_MINI = ['一', '二', '三', '四', '五', '六', '日'] as const
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

function heatLevel(count: number): number {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  if (count <= 4) return 3
  return 4
}

export default function YearView({
  year,
  selectedDateKey,
  onPickMonth,
  onPickDate,
  onWheelYear
}: YearViewProps) {
  const { marksByMonth, pomodorosByMonth, countdowns, ensureMonthLoaded, openQuickTodo } =
    useApp()
  const [slide, setSlide] = useState<{ seq: number; dir: 'next' | 'prev' | null }>({
    seq: 0,
    dir: null
  })
  const [hud, setHud] = useState<{ seq: number; text: string } | null>(null)
  const slideSeqRef = useRef(0)
  const hudSeqRef = useRef(0)
  const hudTimerRef = useRef<number | null>(null)
  const dayClickTimerRef = useRef<number | null>(null)
  const prevYearRef = useRef(year)
  const wheelAccumRef = useRef(0)
  const wheelLastTimeRef = useRef(0)
  const wheelCooldownUntilRef = useRef(0)

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
      if (dayClickTimerRef.current !== null) window.clearTimeout(dayClickTimerRef.current)
    }
  }, [])

  // 年份切换时触发方向性滑入动效与居中毛玻璃年份浮标
  useEffect(() => {
    const prev = prevYearRef.current
    if (year === prev) return
    prevYearRef.current = year
    slideSeqRef.current += 1
    setSlide({ seq: slideSeqRef.current, dir: year > prev ? 'next' : 'prev' })
    hudSeqRef.current += 1
    setHud({ seq: hudSeqRef.current, text: `${year}年` })
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    hudTimerRef.current = window.setTimeout(() => setHud(null), 750)
  }, [year])

  // 迷你日历日期格：单击延迟切换，为双击弹待办卡片留出判定窗口
  const handleDayClick = (dateKey: string) => {
    if (dayClickTimerRef.current !== null) window.clearTimeout(dayClickTimerRef.current)
    dayClickTimerRef.current = window.setTimeout(() => {
      dayClickTimerRef.current = null
      onPickDate(dateKey)
    }, 250)
  }

  const handleDayDoubleClick = (dateKey: string) => {
    if (dayClickTimerRef.current !== null) {
      window.clearTimeout(dayClickTimerRef.current)
      dayClickTimerRef.current = null
    }
    openQuickTodo(dateKey)
  }

  // 预加载全年 12 个月的标记与番茄热力
  useEffect(() => {
    for (const m of MONTHS) ensureMonthLoaded(`${year}-${pad2(m)}`)
  }, [year, ensureMonthLoaded])

  const todayKey = getTodayKey()
  const todayYear = Number(todayKey.slice(0, 4))
  const todayMonth = Number(todayKey.slice(5, 7))
  const selectedYear = Number(selectedDateKey.slice(0, 4))
  const selectedMonth = Number(selectedDateKey.slice(5, 7))
  const highlightMonth =
    selectedYear === year ? selectedMonth : todayYear === year ? todayMonth : null

  const monthData = useMemo(() => {
    return MONTHS.map((m) => {
      const monthKey = `${year}-${pad2(m)}`
      const daysCount = new Date(year, m, 0).getDate()
      const firstWeekday = new Date(year, m - 1, 1, 12, 0, 0, 0).getDay()
      const offset = (firstWeekday + 6) % 7 // 周一为一周起点
      let totalPomo = 0
      const dayPomos: number[] = []
      for (let d = 1; d <= daysCount; d++) {
        const count = pomodorosByMonth[monthKey]?.[`${year}-${pad2(m)}-${pad2(d)}`]?.length ?? 0
        dayPomos.push(count)
        totalPomo += count
      }
      return { month: m, monthKey, daysCount, offset, totalPomo, dayPomos }
    })
  }, [year, pomodorosByMonth])

  const handleWheel = (e: WheelEvent<HTMLElement>) => {
    if (!onWheelYear) return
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
      const delta = wheelAccumRef.current > 0 ? 1 : -1
      wheelAccumRef.current = 0
      wheelCooldownUntilRef.current = now + 320
      onWheelYear(delta)
    }
  }

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden pt-1"
      aria-label={`${year}年全年概览`}
      onWheel={handleWheel}
    >
      <div
        key={`${year}-${slide.seq}`}
        className={`grid min-h-0 flex-1 grid-cols-4 grid-rows-3 gap-2.5 ${
          slide.dir === 'next'
            ? 'animate-slide-next'
            : slide.dir === 'prev'
              ? 'animate-slide-prev'
              : ''
        }`}
      >
      {monthData.map(({ month, monthKey, daysCount, offset, totalPomo, dayPomos }) => {
        const isHighlight = highlightMonth === month
        const firstBlankCount = offset
        const dayCells: number[] = []
        for (let d = 1; d <= daysCount; d++) dayCells.push(d)
        return (
          <article
            key={month}
            className="flex min-h-0 min-w-0 cursor-pointer flex-col rounded-xl border border-black/[0.05] bg-[#FAFAFB] p-2 transition-colors hover:border-accent/40 hover:bg-white dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:bg-white/[0.05]"
            onClick={() => onPickMonth(year, month)}
          >
            <div className="flex shrink-0 items-center justify-between gap-1 pb-0.5">
              <button
                type="button"
                className={`inline-flex h-[18px] items-center rounded-md border-none bg-transparent px-0.5 text-[11.5px] leading-none font-semibold whitespace-nowrap tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isHighlight
                    ? 'text-accent'
                    : 'text-ink hover:bg-black/[0.04] hover:text-accent dark:hover:bg-white/[0.07]'
                }`}
                title={`查看 ${year}年${month}月`}
                onClick={(e) => {
                  e.stopPropagation()
                  onPickMonth(year, month)
                }}
              >
                {month}月
              </button>
              {totalPomo > 0 && (
                <span
                  className="inline-flex shrink-0 items-center gap-[3px] text-[9px] leading-none font-medium text-[#1F9D6D] tabular-nums"
                  title={`${month}月完成 ${totalPomo} 次番茄专注`}
                >
                  <i className="inline-block size-[5px] rounded-full bg-[#1F9D6D]" />
                  {totalPomo}
                </span>
              )}
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-7 content-start">
              {WEEKDAY_MINI.map((w) => (
                <span
                  key={w}
                  className="flex h-[13px] items-center justify-center text-[8px] leading-none font-medium text-faint select-none"
                  aria-hidden="true"
                >
                  {w}
                </span>
              ))}
              {Array.from({ length: firstBlankCount }, (_, i) => (
                <span key={`blank-${i}`} className="h-[17px]" aria-hidden="true" />
              ))}
              {dayCells.map((d) => {
                const dateKey = `${monthKey}-${pad2(d)}`
                const isToday = dateKey === todayKey
                const isSelected = dateKey === selectedDateKey
                const weekdayIdx = new Date(year, month - 1, d, 12, 0, 0, 0).getDay()
                const isWeekend = weekdayIdx === 0 || weekdayIdx === 6
                const pomoCount = dayPomos[d - 1] ?? 0
                const level = heatLevel(pomoCount)
                const markCount = marksByMonth[monthKey]?.[dateKey]?.length ?? 0
                const hasCountdown = countdowns.some((cd) => doesCountdownHitDate(cd, dateKey))
                const titleParts = [dateKey]
                if (markCount > 0) titleParts.push(`待办 ${markCount}`)
                if (pomoCount > 0) titleParts.push(`番茄专注 ${pomoCount} 次`)
                if (hasCountdown) titleParts.push('倒数日')

                const tone = isToday
                  ? 'bg-accent font-semibold text-white shadow-sm shadow-accent/30'
                  : isSelected
                    ? 'bg-transparent font-semibold text-accent ring-1 ring-accent/45'
                    : isWeekend
                      ? 'bg-transparent text-[#E0685A] hover:bg-black/[0.05] dark:text-[#F08375] dark:hover:bg-white/[0.08]'
                      : 'bg-transparent text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'

                return (
                  <button
                    key={dateKey}
                    type="button"
                    data-heat={isToday ? 0 : level}
                    className={`relative mx-auto flex size-[17px] items-center justify-center rounded-full border-none p-0 text-[9.5px] leading-none tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${tone}`}
                    title={titleParts.join(' · ')}
                    aria-label={titleParts.join('，')}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDayClick(dateKey)
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      handleDayDoubleClick(dateKey)
                    }}
                  >
                    {d}
                    {markCount > 0 && (
                      <i
                        className={`pointer-events-none absolute bottom-[1px] left-1/2 size-[3px] -translate-x-1/2 rounded-full ${
                          isToday ? 'bg-white/90' : 'bg-accent'
                        }`}
                      />
                    )}
                    {hasCountdown && (
                      <i className="pointer-events-none absolute -top-[1px] -right-[1px] size-[3px] rounded-full bg-[#B27A2B]" />
                    )}
                  </button>
                )
              })}
            </div>
          </article>
        )
      })}
      </div>
      {hud && (
        <div
          key={hud.seq}
          className="animate-month-hud pointer-events-none absolute top-1/2 left-1/2 z-30 rounded-2xl border border-black/[0.08] bg-white/90 px-5 py-2.5 text-[18px] font-semibold tracking-wide text-ink shadow-xl backdrop-blur-md tabular-nums dark:border-white/[0.1] dark:bg-[#1E222B]/90"
        >
          {hud.text}
        </div>
      )}
    </div>
  )
}
