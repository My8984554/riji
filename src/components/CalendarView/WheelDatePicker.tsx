import { useEffect, useMemo, useRef, useState } from 'react'
import type { WheelEvent } from 'react'

export type CalendarGranularity = 'year' | 'month' | 'day'

export interface WheelDatePickerProps {
  open: boolean
  mode: CalendarGranularity
  year: number
  month: number
  day: number
  onSelect: (next: { year: number; month: number; day: number }) => void
  onJumpToday: () => void
  onClose: () => void
}

const ITEM_H = 36
const PAD = 72
const MIN_YEAR = 1901
const MAX_YEAR = 2099

interface WheelItem {
  value: number
  label: string
}

const YEAR_ITEMS: WheelItem[] = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => {
  const y = MIN_YEAR + i
  return { value: y, label: `${y}年` }
})
const MONTH_ITEMS: WheelItem[] = Array.from({ length: 12 }, (_, i) => {
  const m = i + 1
  return { value: m, label: `${m}月` }
})

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function clampDay(year: number, month: number, day: number): number {
  return Math.min(Math.max(1, day), daysInMonth(year, month))
}

interface WheelColumnProps {
  items: WheelItem[]
  value: number
  ariaLabel: string
  onChange: (value: number) => void
  onCommit?: () => void
}

function WheelColumn({ items, value, ariaLabel, onChange, onCommit }: WheelColumnProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<number | null>(null)
  const ignoreUntilRef = useRef(0)
  const selectedIndex = Math.max(
    0,
    items.findIndex((it) => it.value === value)
  )
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const activeIndexRef = useRef(selectedIndex)
  activeIndexRef.current = activeIndex

  // 打开 / 外部值变化（如切换年月导致日期被裁剪）时，瞬间定位到选中项
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const idx = Math.max(
      0,
      items.findIndex((it) => it.value === value)
    )
    const target = idx * ITEM_H
    if (Math.abs(el.scrollTop - target) > 1) {
      ignoreUntilRef.current = Date.now() + 120
      el.scrollTop = target
    }
    if (activeIndexRef.current !== idx) {
      setActiveIndex(idx)
    }
  }, [items, value])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleScroll = () => {
    const el = scrollerRef.current
    if (!el) return
    const maxIdx = Math.max(0, items.length - 1)
    const idx = Math.min(maxIdx, Math.max(0, Math.round(el.scrollTop / ITEM_H)))
    if (idx !== activeIndexRef.current) {
      activeIndexRef.current = idx
      setActiveIndex(idx)
    }
    if (Date.now() < ignoreUntilRef.current) return
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      const node = scrollerRef.current
      if (!node) return
      const settleIdx = Math.min(maxIdx, Math.max(0, Math.round(node.scrollTop / ITEM_H)))
      const picked = items[settleIdx]
      if (picked && picked.value !== value) onChange(picked.value)
    }, 80)
  }

  const handleRowClick = (idx: number) => {
    const el = scrollerRef.current
    if (!el) return
    el.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' })
  }

  const handleRowDoubleClick = (item: WheelItem) => {
    onChange(item.value)
    onCommit?.()
  }

  return (
    <div
      className="relative h-[180px] min-w-0 select-none"
      role="group"
      aria-label={ariaLabel}
      onWheel={(e: WheelEvent<HTMLDivElement>) => e.stopPropagation()}
    >
      <div className="pointer-events-none absolute inset-x-1 top-[72px] h-[36px] rounded-lg bg-accent-soft" />
      <div
        ref={scrollerRef}
        className="h-[180px] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden!"
        style={{
          scrollbarWidth: 'none',
          paddingTop: PAD,
          paddingBottom: PAD,
          maskImage:
            'linear-gradient(to bottom, transparent, black 26%, black 74%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent, black 26%, black 74%, transparent)'
        }}
        onScroll={handleScroll}
      >
        {items.map((item, idx) => {
          const dist = Math.abs(idx - activeIndex)
          const tone =
            dist === 0
              ? 'font-semibold text-ink'
              : dist === 1
                ? 'font-medium text-muted'
                : 'font-normal text-faint'
          return (
            <button
              key={item.value}
              type="button"
              className={`flex h-[36px] w-full shrink-0 snap-center items-center justify-center border-none bg-transparent px-1 text-[13.5px] leading-none whitespace-nowrap tabular-nums outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 ${tone}`}
              aria-selected={idx === activeIndex}
              title={item.label}
              onClick={() => handleRowClick(idx)}
              onDoubleClick={() => handleRowDoubleClick(item)}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function WheelDatePicker({
  open,
  mode,
  year,
  month,
  day,
  onSelect,
  onJumpToday,
  onClose
}: WheelDatePickerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState({ year, month, day })

  // 每次打开都以当前视图日期初始化暂存态
  useEffect(() => {
    if (!open) return
    setDraft({ year, month, day: clampDay(year, month, day) })
  }, [open, year, month, day])

  // 点击外部关闭（触发器所在的锚点容器不算外部，交给触发器自己切换）
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      const root = rootRef.current
      if (!root) return
      const target = e.target as Node | null
      if (target && root.contains(target)) return
      const anchor = root.parentElement
      if (target && anchor?.hasAttribute('data-wheel-picker-anchor') && anchor.contains(target)) {
        return
      }
      onClose()
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('mousedown', handlePointerDown, true)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open, onClose])

  const daysCount = daysInMonth(draft.year, draft.month)
  const safeDay = Math.min(Math.max(1, draft.day), daysCount)
  const dayItems = useMemo<WheelItem[]>(
    () =>
      Array.from({ length: daysCount }, (_, i) => {
        const d = i + 1
        return { value: d, label: `${d}日` }
      }),
    [daysCount]
  )

  if (!open) return null

  const columnCount = mode === 'year' ? 1 : mode === 'month' ? 2 : 3
  const cardWidth = mode === 'year' ? 176 : mode === 'month' ? 188 : 236

  const handleYearChange = (y: number) => {
    setDraft((prev) => ({
      year: y,
      month: prev.month,
      day: clampDay(y, prev.month, prev.day)
    }))
  }

  const handleMonthChange = (m: number) => {
    setDraft((prev) => ({
      year: prev.year,
      month: m,
      day: clampDay(prev.year, m, prev.day)
    }))
  }

  const handleDayChange = (d: number) => {
    setDraft((prev) => ({ ...prev, day: d }))
  }

  const handleConfirm = () => {
    onSelect({ year: draft.year, month: draft.month, day: safeDay })
    onClose()
  }

  const handleJumpToday = () => {
    onJumpToday()
    onClose()
  }

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="选择日期"
      className="absolute top-full left-0 z-40 mt-1.5 animate-banner-in rounded-2xl border border-black/[0.08] bg-white/95 p-3 shadow-[0_12px_36px_rgba(15,23,42,0.16)] backdrop-blur-md dark:border-white/[0.1] dark:bg-[#1E222B]/95"
      style={{ width: cardWidth }}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="grid w-full"
        style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
      >
        <WheelColumn
          items={YEAR_ITEMS}
          value={draft.year}
          ariaLabel="选择年份"
          onChange={handleYearChange}
          onCommit={handleConfirm}
        />
        {mode !== 'year' && (
          <WheelColumn
            items={MONTH_ITEMS}
            value={draft.month}
            ariaLabel="选择月份"
            onChange={handleMonthChange}
            onCommit={handleConfirm}
          />
        )}
        {mode === 'day' && (
          <WheelColumn
            items={dayItems}
            value={safeDay}
            ariaLabel="选择日期"
            onChange={handleDayChange}
            onCommit={handleConfirm}
          />
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-black/[0.05] pt-2 dark:border-white/[0.07]">
        <button
          type="button"
          className="inline-flex h-7 items-center justify-center rounded-full border-none bg-[#F3F4F7] px-2.5 text-[11.5px] font-medium whitespace-nowrap text-muted transition-colors hover:text-ink dark:bg-white/[0.06] dark:hover:bg-white/[0.1]"
          title="回到今天"
          onClick={handleJumpToday}
        >
          今天
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="inline-flex h-7 items-center justify-center rounded-full border-none bg-transparent px-2.5 text-[11.5px] font-medium whitespace-nowrap text-muted transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.07]"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="inline-flex h-7 items-center justify-center rounded-full border-none bg-accent px-3.5 text-[11.5px] font-medium whitespace-nowrap text-white shadow-sm transition-colors hover:bg-accent-hover"
            onClick={handleConfirm}
          >
            确定
          </button>
        </div>
      </div>
    </div>
  )
}
