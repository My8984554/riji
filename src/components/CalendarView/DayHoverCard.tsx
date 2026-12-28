import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { getDayDetailMeta } from '../../services/calendarEngine'
import { doesCountdownHitDate, getMonthKey } from '../../utils/date'

export interface DayHoverCardProps {
  dateKey: string
  anchorRect: {
    top: number
    left: number
    right: number
    bottom: number
    width: number
    height: number
  }
}

const LEFT_WITH_TODOS = 222
const LEFT_SOLO = 244
const RIGHT_W = 224
const GAP = 10
const VIEWPORT_MARGIN = 12
const MAX_TODOS = 6

const LEFT_CARD_CLASS =
  'rounded-2xl border border-black/[0.08] bg-white/96 shadow-[0_12px_32px_rgba(15,23,42,0.14)] backdrop-blur-md dark:border-white/[0.1] dark:bg-[#1E222B]/96'

export default function DayHoverCard({ dateKey, anchorRect }: DayHoverCardProps) {
  const { marksByMonth, pomodorosByMonth, countdowns } = useApp()
  const meta = useMemo(() => getDayDetailMeta(dateKey), [dateKey])
  const monthKey = getMonthKey(dateKey)
  const marks = marksByMonth[monthKey]?.[dateKey] ?? []
  const pomoCount = pomodorosByMonth[monthKey]?.[dateKey]?.length ?? 0
  const hitCountdowns = countdowns.filter((cd) => doesCountdownHitDate(cd, dateKey))
  const hasTodos = marks.length > 0
  const yi = (meta.yi ?? []).slice(0, 6)
  const ji = (meta.ji ?? []).slice(0, 6)

  const sortedMarks = useMemo(
    () => [...marks].sort((a, b) => Number(a.done === true) - Number(b.done === true)),
    [marks]
  )
  const doneCount = marks.filter((m) => m.done === true).length
  const visibleMarks = sortedMarks.slice(0, MAX_TODOS)
  const moreCount = marks.length - visibleMarks.length

  const totalWidth = hasTodos ? LEFT_WITH_TODOS + GAP + RIGHT_W : LEFT_SOLO
  const estHeight = hasTodos ? 268 : 228

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800

  const minLeft = VIEWPORT_MARGIN
  const maxLeft = Math.max(VIEWPORT_MARGIN, viewportW - totalWidth - VIEWPORT_MARGIN)
  const clampLeft = (value: number) => Math.max(minLeft, Math.min(value, maxLeft))

  let left: number
  let top: number
  const rightCandidate = anchorRect.right + GAP
  const leftCandidate = anchorRect.left - totalWidth - GAP

  if (rightCandidate <= viewportW - VIEWPORT_MARGIN) {
    left = clampLeft(rightCandidate)
    top = anchorRect.top
  } else if (leftCandidate >= VIEWPORT_MARGIN) {
    left = clampLeft(leftCandidate)
    top = anchorRect.top
  } else {
    // 左右均放不下：优先格子正上方，其次正下方，并在格子上水平居中后 clamp
    const centered = clampLeft(anchorRect.left + anchorRect.width / 2 - totalWidth / 2)
    const aboveTop = anchorRect.top - estHeight - GAP
    const belowTop = anchorRect.bottom + GAP
    left = centered
    top = aboveTop >= VIEWPORT_MARGIN ? aboveTop : belowTop
  }
  top = Math.max(VIEWPORT_MARGIN, Math.min(top, viewportH - estHeight - VIEWPORT_MARGIN))

  const badgeItems: { key: string; text: string; tone: string }[] = []
  if (meta.holidayBadge) {
    badgeItems.push({
      key: 'holiday',
      text: `${meta.holidayBadge}${meta.holidayName ? ` ${meta.holidayName}` : ''}`,
      tone: meta.holidayBadge === '休' ? 'bg-rest-soft text-rest' : 'bg-work-soft text-work'
    })
  }
  if (meta.solarTerm) {
    badgeItems.push({ key: 'solarTerm', text: meta.solarTerm, tone: 'bg-accent-soft text-accent' })
  }
  meta.festivals
    .filter((name) => name !== meta.holidayName)
    .forEach((name) => {
      badgeItems.push({ key: `festival-${name}`, text: name, tone: 'bg-rest-soft text-rest' })
    })

  return (
    <div
      role="tooltip"
      aria-label={`${dateKey} 黄历速览`}
      className="pointer-events-none fixed z-40 flex animate-fade-in items-start gap-2.5"
      style={{ left, top, width: totalWidth }}
    >
      <div
        className={`${LEFT_CARD_CLASS} shrink-0 p-3.5`}
        style={{ width: hasTodos ? LEFT_WITH_TODOS : LEFT_SOLO }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-[13px] leading-none font-semibold text-ink tabular-nums">
            {meta.solarLabel}
          </span>
          <span className="shrink-0 text-[11px] leading-none text-muted">{meta.weekdayLabel}</span>
          <span className="ml-auto inline-flex h-[18px] shrink-0 items-center rounded-full bg-accent-soft px-1.5 text-[10px] font-semibold whitespace-nowrap text-accent tabular-nums">
            {meta.offsetLabel}
          </span>
        </div>

        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] leading-[1.4] text-muted">
          <span>{meta.lunarFullLabel}</span>
          <span className="text-faint">·</span>
          <span>{meta.ganzhiLabel}</span>
        </div>

        {badgeItems.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {badgeItems.map((item) => (
              <span
                key={item.key}
                className={`inline-flex h-[17px] items-center rounded-[5px] px-1.5 text-[9.5px] leading-none font-semibold whitespace-nowrap ${item.tone}`}
              >
                {item.text}
              </span>
            ))}
          </div>
        )}

        <div className="mt-2 flex flex-col gap-1.5">
          <div className="flex min-w-0 items-start gap-1.5">
            <span className="mt-px inline-flex h-[17px] shrink-0 items-center rounded-[5px] bg-emerald-500/12 px-1.5 text-[9.5px] leading-none font-semibold text-emerald-700 dark:text-emerald-300">
              宜
            </span>
            <span className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5 text-[10.5px] leading-[1.45] text-muted">
              {yi.length > 0 ? (
                yi.map((item) => <span key={item}>{item}</span>)
              ) : (
                <span className="text-faint">—</span>
              )}
            </span>
          </div>
          <div className="flex min-w-0 items-start gap-1.5">
            <span className="mt-px inline-flex h-[17px] shrink-0 items-center rounded-[5px] bg-rose-500/12 px-1.5 text-[9.5px] leading-none font-semibold text-rose-700 dark:text-rose-300">
              忌
            </span>
            <span className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5 text-[10.5px] leading-[1.45] text-muted">
              {ji.length > 0 ? (
                ji.map((item) => <span key={item}>{item}</span>)
              ) : (
                <span className="text-faint">—</span>
              )}
            </span>
          </div>
        </div>

        {(hitCountdowns.length > 0 || pomoCount > 0) && (
          <div className="mt-2 flex flex-col gap-1 border-t border-black/[0.06] pt-2 text-[10.5px] leading-[1.45] dark:border-white/[0.08]">
            {hitCountdowns.length > 0 && (
              <div className="flex min-w-0 items-start gap-1.5">
                <span className="shrink-0 text-muted">倒数日</span>
                <span className="min-w-0 flex-1 truncate text-ink">
                  {hitCountdowns.map((cd) => cd.title).join(' · ')}
                </span>
              </div>
            )}
            {pomoCount > 0 && (
              <div className="flex min-w-0 items-start gap-1.5">
                <span className="shrink-0 text-muted">番茄</span>
                <span className="min-w-0 flex-1 truncate text-ink">🍅 {pomoCount} 次专注</span>
              </div>
            )}
          </div>
        )}

        <div className="mt-2 border-t border-black/[0.06] pt-1.5 text-center text-[10px] leading-none text-faint dark:border-white/[0.08]">
          单击详情 · 双击速记 · 右键更多
        </div>
      </div>

      {hasTodos && (
        <div className={`${LEFT_CARD_CLASS} shrink-0 p-3.5`} style={{ width: RIGHT_W }}>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="text-[12px] leading-none font-semibold text-ink">当日待办</span>
            <span
              className="ml-auto inline-flex h-[18px] shrink-0 items-center rounded-full bg-accent-soft px-2 text-[10px] leading-none font-semibold whitespace-nowrap text-accent tabular-nums"
              title="已完成 / 总数"
            >
              {doneCount > 0 ? `${doneCount}/${marks.length}` : `${marks.length} 项`}
            </span>
          </div>

          <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
            {visibleMarks.map((mark) => {
              const isDone = mark.done === true
              const accent = mark.color || 'var(--color-accent)'
              return (
                <li key={mark.id} className="flex min-w-0 items-start gap-1.5">
                  <span
                    className={`mt-[1px] inline-flex size-[13px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${
                      isDone ? 'border-transparent text-white' : 'border-solid bg-transparent'
                    }`}
                    style={
                      isDone
                        ? { backgroundColor: accent, opacity: 0.55 }
                        : { borderColor: accent }
                    }
                  >
                    {isDone && <Check size={8} strokeWidth={3.5} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="flex min-w-0 items-center gap-1">
                      {mark.emoji && (
                        <span
                          className={`shrink-0 text-[11px] leading-none ${
                            isDone ? 'opacity-50' : ''
                          }`}
                        >
                          {mark.emoji}
                        </span>
                      )}
                      <span
                        className={`min-w-0 flex-1 truncate text-[11px] leading-[1.4] font-medium ${
                          isDone ? 'text-faint line-through opacity-65' : 'text-ink'
                        }`}
                      >
                        {mark.title}
                      </span>
                    </span>
                    {mark.note && (
                      <span
                        className={`truncate text-[10px] leading-[1.35] ${
                          isDone ? 'text-faint opacity-70' : 'text-muted'
                        }`}
                      >
                        {mark.note}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>

          {moreCount > 0 && (
            <div className="mt-2 border-t border-black/[0.06] pt-1.5 text-[10px] leading-none text-faint dark:border-white/[0.08]">
              还有 {moreCount} 条，单击查看全部
            </div>
          )}
        </div>
      )}
    </div>
  )
}
