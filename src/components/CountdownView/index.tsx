import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown, MoreHorizontal, Pencil, Pin, Plus, Trash2, X } from 'lucide-react'
import { Solar } from 'lunar-javascript'
import { useApp } from '../../context/AppContext'
import { getDayDetailMeta, getNextLegalHoliday, resolveLunarToSolarDateKey } from '../../services/calendarEngine'
import { MARK_COLORS } from '../../services/db'
import {
  computeCountdownMeta,
  formatSmartCountdownParts,
  getTodayKey
} from '../../utils/date'
import type { CountdownDisplayMode } from '../../utils/date'
import type { CountdownDay, CountdownMeta, CountdownRepeat } from '../../types/riji'

const COUNTDOWN_EMOJIS = ['🎂', '🎉', '💕', '💍', '✈️', '🎓', '🏖️', '🎯', '🏮', '📚', '🌟', '🎁']

const FILTERS: ReadonlyArray<{ id: 'all' | 'upcoming' | 'past'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'upcoming', label: '进行中' },
  { id: 'past', label: '已过去' }
]

const REPEAT_OPTIONS: ReadonlyArray<{ id: CountdownRepeat; label: string; hint: string }> = [
  { id: 'none', label: '不循环', hint: '只记这一天' },
  { id: 'monthly', label: '每月', hint: '每月循环 · 如发薪日' },
  { id: 'yearly-solar', label: '每年公历', hint: '每年公历同一天循环' },
  { id: 'yearly-lunar', label: '每年农历', hint: '每年农历循环 · 如农历生日' }
]

const LUNAR_MONTH_LABELS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'] as const
const LUNAR_DAY_LABELS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
] as const

const FIELD_LABEL = 'text-[11px] font-medium tracking-[0.02em] text-muted'
const INPUT_BASE =
  'h-10 w-full rounded-xl border border-transparent bg-[#F6F7F9] px-3.5 text-[13px] text-ink transition-colors placeholder:text-faint hover:bg-[#EFF1F4] focus:border-accent focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:hover:bg-white/[0.07] dark:focus:bg-white/[0.07]'

interface SortedCountdown {
  item: CountdownDay
  meta: CountdownMeta
}

function formatSlashDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return `${y}/${m}/${d}`
}

function describeTargetDate(effectiveDate: string): string {
  const slash = formatSlashDate(effectiveDate)
  try {
    const detail = getDayDetailMeta(effectiveDate)
    const lunarBare = detail.lunarFullLabel.replace(/^农历/, '')
    if (detail.festivals.length > 0) return `${lunarBare} (${slash})`
    if (detail.solarTerm) return `${detail.solarTerm} (${slash})`
  } catch {
    /* 忽略异常日期，回退为纯公历 */
  }
  return slash
}

function softTint(hex?: string): string {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return 'var(--color-accent-soft)'
  return `${hex}1F`
}

function lunarFieldsFromSolar(dateKey: string): { month: number; day: number } {
  try {
    const [y, m, d] = dateKey.split('-').map(Number)
    const lunar = Solar.fromYmd(y, m, d).getLunar()
    const month = Math.abs(lunar.getMonth())
    const day = lunar.getDay()
    if (month >= 1 && month <= 12 && day >= 1 && day <= 30) return { month, day }
  } catch {
    /* 忽略非法日期 */
  }
  return { month: 1, day: 1 }
}

function resolveItemRepeat(item: CountdownDay): CountdownRepeat {
  return item.repeatType ?? (item.repeatYearly ? 'yearly-solar' : 'none')
}

function describeRepeat(item: CountdownDay): string | null {
  const repeat = resolveItemRepeat(item)
  if (repeat === 'monthly') return '每月循环'
  if (repeat === 'yearly-solar') return '每年公历'
  if (repeat === 'yearly-lunar') {
    const monthLabel = item.lunarMonth ? LUNAR_MONTH_LABELS[item.lunarMonth - 1] : undefined
    const dayLabel = item.lunarDay ? LUNAR_DAY_LABELS[item.lunarDay - 1] : undefined
    if (monthLabel && dayLabel) return `农历${monthLabel}${dayLabel}`
    return '每年农历'
  }
  return null
}

export default function CountdownView() {
  const {
    countdowns,
    addOrUpdateCountdown,
    removeCountdown,
    togglePinCountdown,
    pushToast,
    quickCountdownDate,
    clearQuickCountdownDate
  } = useApp()

  const todayKey = getTodayKey()
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'past'>('all')
  const [displayMode, setDisplayMode] = useState<CountdownDisplayMode>('smart')
  const [cardUnitOverrides, setCardUnitOverrides] = useState<Record<string, CountdownDisplayMode>>({})

  const resolveEffectiveUnit = (cardKey: string, daysLeft: number): CountdownDisplayMode => {
    const explicit = cardUnitOverrides[cardKey] ?? displayMode
    if (explicit !== 'smart') return explicit
    if (daysLeft >= 30) return 'months'
    if (daysLeft < 0 && Math.abs(daysLeft) >= 7) return 'weeks'
    return 'days'
  }

  const cycleCardUnit = (cardKey: string, daysLeft: number) => {
    if (daysLeft === 0) return
    const curUnit = resolveEffectiveUnit(cardKey, daysLeft)
    const nextUnit: CountdownDisplayMode =
      curUnit === 'days' ? 'weeks' : curUnit === 'weeks' ? 'months' : 'days'
    setCardUnitOverrides((prev) => ({ ...prev, [cardKey]: nextUnit }))
  }

  const nextHoliday = useMemo(() => getNextLegalHoliday(todayKey), [todayKey])
  const showAutoHoliday = filter !== 'past' && nextHoliday !== null
  const holidayCardKey = nextHoliday ? `legal-holiday-${nextHoliday.dateKey}` : 'legal-holiday'
  const holidayMode = cardUnitOverrides[holidayCardKey] ?? displayMode
  const holidayParts =
    nextHoliday && !nextHoliday.isOngoing
      ? formatSmartCountdownParts(nextHoliday.daysLeft, holidayMode).parts
      : []
  const holidayEmoji = nextHoliday?.name.includes('春节') ? '🎉' : '🏖️'
  const holidaySubtitle = nextHoliday
    ? nextHoliday.isOngoing
      ? '享受假期吧'
      : `距离 ${describeTargetDate(nextHoliday.dateKey)} 还有`
    : ''
  const holidayAria = nextHoliday
    ? `下一个法定假期 ${nextHoliday.name}，${
        nextHoliday.isOngoing
          ? '假期中，享受假期吧'
          : `${holidayParts.map((p) => `${p.num}${p.unit || ''}`).join('')}，${holidaySubtitle}`
      }`
    : ''

  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<CountdownDay | null>(null)
  const [title, setTitle] = useState('')
  const [targetDate, setTargetDate] = useState<string>(todayKey)
  const [emoji, setEmoji] = useState('')
  const [color, setColor] = useState<string>(MARK_COLORS[0].hex)
  const [repeatType, setRepeatType] = useState<CountdownRepeat>('none')
  const [lunarMonth, setLunarMonth] = useState(1)
  const [lunarDay, setLunarDay] = useState(1)
  const [pinned, setPinned] = useState(false)

  const sorted = useMemo<SortedCountdown[]>(() => {
    const list = countdowns
      .map((item) => ({ item, meta: computeCountdownMeta(item, todayKey) }))
      .filter(({ meta }) => {
        if (filter === 'upcoming') return meta.daysLeft >= 0
        if (filter === 'past') return meta.daysLeft < 0
        return true
      })
    return list.sort((a, b) => {
      if (a.item.pinned !== b.item.pinned) return a.item.pinned ? -1 : 1
      const aExpired = a.meta.daysLeft < 0
      const bExpired = b.meta.daysLeft < 0
      if (aExpired !== bExpired) return aExpired ? 1 : -1
      if (!aExpired) return a.meta.daysLeft - b.meta.daysLeft
      return Math.abs(a.meta.daysLeft) - Math.abs(b.meta.daysLeft)
    })
  }, [countdowns, filter, todayKey])

  const resetForm = () => {
    setEditingItem(null)
    setTitle('')
    setTargetDate(todayKey)
    setEmoji('')
    setColor(MARK_COLORS[0].hex)
    setRepeatType('none')
    setLunarMonth(1)
    setLunarDay(1)
    setPinned(false)
  }

  const closeForm = () => {
    setFormOpen(false)
    resetForm()
  }

  useEffect(() => {
    if (!formOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFormOpen(false)
        resetForm()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [formOpen])

  useEffect(() => {
    if (!quickCountdownDate) return
    resetForm()
    setTargetDate(quickCountdownDate)
    setFormOpen(true)
    clearQuickCountdownDate()
  }, [quickCountdownDate, clearQuickCountdownDate])

  const openCreate = () => {
    resetForm()
    setFormOpen(true)
  }

  const openEdit = (item: CountdownDay) => {
    setEditingItem(item)
    setTitle(item.title)
    setTargetDate(item.targetDate)
    setEmoji(item.emoji || '')
    setColor(item.color || MARK_COLORS[0].hex)
    const nextRepeat = resolveItemRepeat(item)
    setRepeatType(nextRepeat)
    if (nextRepeat === 'yearly-lunar') {
      const derived = lunarFieldsFromSolar(item.targetDate)
      setLunarMonth(item.lunarMonth || derived.month)
      setLunarDay(item.lunarDay || derived.day)
    } else {
      setLunarMonth(1)
      setLunarDay(1)
    }
    setPinned(item.pinned)
    setFormOpen(true)
  }

  const handleRepeatChange = (next: CountdownRepeat) => {
    if (next === repeatType) return
    setRepeatType(next)
    if (next === 'yearly-lunar') {
      const derived = lunarFieldsFromSolar(targetDate)
      setLunarMonth(derived.month)
      setLunarDay(derived.day)
    }
  }

  const lunarMeta = useMemo<CountdownMeta | null>(() => {
    if (repeatType !== 'yearly-lunar') return null
    return computeCountdownMeta({ targetDate, repeatType: 'yearly-lunar', lunarMonth, lunarDay }, todayKey)
  }, [repeatType, targetDate, lunarMonth, lunarDay, todayKey])

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      pushToast('请先填写倒数日标题', 'warning')
      return
    }
    let saveTargetDate = targetDate
    if (repeatType === 'yearly-lunar') {
      const sameLunarAsEditing =
        editingItem &&
        resolveItemRepeat(editingItem) === 'yearly-lunar' &&
        editingItem.lunarMonth === lunarMonth &&
        editingItem.lunarDay === lunarDay
      const resolved = sameLunarAsEditing
        ? editingItem.targetDate
        : lunarMeta?.effectiveDate || resolveLunarToSolarDateKey(Number(todayKey.slice(0, 4)), lunarMonth, lunarDay)
      if (!resolved) {
        pushToast('请选择有效的农历日期', 'warning')
        return
      }
      saveTargetDate = resolved
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      pushToast('请选择有效的目标日期', 'warning')
      return
    }
    const repeatYearly = repeatType === 'yearly-solar' || repeatType === 'yearly-lunar'
    addOrUpdateCountdown({
      ...(editingItem ? { id: editingItem.id, createdAt: editingItem.createdAt } : {}),
      title: cleanTitle,
      targetDate: saveTargetDate,
      emoji: emoji.trim() || undefined,
      color,
      repeatYearly,
      repeatType,
      ...(repeatType === 'yearly-lunar' ? { lunarMonth, lunarDay } : {}),
      pinned
    })
    pushToast(editingItem ? '已更新倒数日' : '已新建倒数日', 'success')
    closeForm()
  }

  const handleDelete = (item: CountdownDay) => {
    removeCountdown(item.id)
    pushToast(`已删除倒数日：${item.title}`, 'info')
  }

  const handleTogglePin = (item: CountdownDay) => {
    togglePinCountdown(item.id)
    pushToast(item.pinned ? `已取消置顶：${item.title}` : `已置顶：${item.title}`, 'info')
  }

  const DISPLAY_MODE_ORDER: ReadonlyArray<CountdownDisplayMode> = ['smart', 'days', 'weeks', 'months']
  const DISPLAY_MODE_LABEL: Record<CountdownDisplayMode, string> = {
    smart: '智能格式',
    days: '纯天数格式',
    weeks: '周数格式',
    months: '月数格式'
  }

  const toggleDisplayMode = () => {
    setCardUnitOverrides({})
    setDisplayMode((prev) => {
      const idx = DISPLAY_MODE_ORDER.indexOf(prev)
      const next = DISPLAY_MODE_ORDER[(idx + 1) % DISPLAY_MODE_ORDER.length]
      pushToast(`已切换为${DISPLAY_MODE_LABEL[next]}（也可点击卡片数字单独切换）`, 'info')
      return next
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#FAFAFB] dark:bg-[#13161B]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-7">
        <div className="flex min-w-0 items-center gap-4">
          <h1 className="m-0 text-[17px] font-semibold tracking-[0.01em] whitespace-nowrap text-ink">
            倒数纪念日
          </h1>
          <div
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#EEF0F3] p-[3px] dark:bg-white/[0.06]"
            role="tablist"
            aria-label="筛选倒数纪念日"
          >
            {FILTERS.map((f) => {
              const active = filter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`inline-flex h-7 items-center rounded-full border-none px-3 text-[11.5px] whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    active
                      ? 'bg-white font-semibold text-ink shadow-sm dark:bg-[#2A2F3A]'
                      : 'bg-transparent font-medium text-muted hover:text-ink'
                  }`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            className="inline-flex size-8 items-center justify-center rounded-full text-accent outline-none transition-colors hover:bg-accent/10 focus-visible:ring-2 focus-visible:ring-accent/40"
            title="新建倒数日"
            aria-label="新建倒数日"
            onClick={openCreate}
          >
            <Plus size={19} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="inline-flex size-8 items-center justify-center rounded-full text-muted outline-none transition-colors hover:bg-black/[0.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 dark:hover:bg-white/[0.07]"
            title={`当前：${DISPLAY_MODE_LABEL[displayMode]}，点击全局切换（也可点单卡数字切换）`}
            aria-label="切换倒数日单位格式"
            onClick={toggleDisplayMode}
          >
            <MoreHorizontal size={19} strokeWidth={2} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-7">
        {sorted.length === 0 && !showAutoHoliday ? (
          <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 text-center">
            <svg width="104" height="80" viewBox="0 0 104 80" fill="none" aria-hidden="true">
              <rect
                x="16"
                y="10"
                width="72"
                height="60"
                rx="16"
                className="fill-white dark:fill-white/[0.05]"
              />
              <rect x="16" y="10" width="72" height="16" rx="8" className="fill-accent/15" />
              <circle cx="30" cy="18" r="2" className="fill-accent" />
              <circle cx="40" cy="18" r="2" className="fill-accent/40" />
              <rect x="28" y="36" width="34" height="6" rx="3" className="fill-accent/20 dark:fill-white/[0.12]" />
              <rect x="28" y="48" width="48" height="6" rx="3" className="fill-accent/12 dark:fill-white/[0.08]" />
              <circle cx="78" cy="56" r="13" className="fill-accent" />
              <path
                d="M73 56l3.5 3.5L83 52"
                className="stroke-white"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <p className="m-0 text-[14px] font-semibold text-ink">
              {filter === 'all' ? '还没有倒数纪念日' : filter === 'upcoming' ? '没有进行中的倒数日' : '没有已过去的倒数日'}
            </p>
            <p className="m-0 max-w-[320px] text-[12px] leading-[1.7] text-muted">
              点击右上角 + 记下生日、纪念日或重要节点，开启每年循环后会自动推算下一次日期。
            </p>
            {filter === 'all' && (
              <button
                type="button"
                className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-5 text-[12.5px] font-medium text-white shadow-sm outline-none transition-colors hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/40"
                onClick={openCreate}
              >
                <Plus size={15} strokeWidth={2.2} />
                新建倒数日
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {showAutoHoliday && nextHoliday && (
              <article
                key={`legal-holiday-${nextHoliday.dateKey}`}
                className="relative flex min-h-[196px] flex-col items-center justify-center gap-3 rounded-2xl bg-white px-4 pt-8 pb-7 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-16px_rgba(15,23,42,0.16)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_2px_6px_rgba(15,23,42,0.05),0_18px_36px_-18px_rgba(15,23,42,0.24)] dark:bg-[#1D2129] dark:shadow-black/25"
                aria-label={holidayAria}
              >
                <span className="absolute top-3 left-3 inline-flex h-[18px] items-center rounded-full bg-rest-soft px-2 text-[10px] font-semibold tracking-[0.02em] whitespace-nowrap text-rest">
                  法定假期 · 自动
                </span>

                <div className="flex max-w-full min-w-0 items-center justify-center gap-2">
                  <span
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-rest-soft text-[17px] leading-none"
                    aria-hidden="true"
                  >
                    {holidayEmoji}
                  </span>
                  <h2
                    className="m-0 min-w-0 truncate text-[13.5px] font-semibold tracking-[0.01em] text-ink"
                    title={nextHoliday.name}
                  >
                    {nextHoliday.name}
                  </h2>
                </div>

                {nextHoliday.isOngoing ? (
                  <div className="flex items-baseline justify-center whitespace-nowrap text-accent">
                    <span className="text-[34px] leading-[1] font-semibold tracking-[-0.02em]">
                      假期中
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="flex cursor-pointer items-baseline justify-center gap-0.5 rounded-xl border-none bg-transparent px-3 py-1 whitespace-nowrap text-accent tabular-nums outline-none transition-all hover:bg-accent-soft/75 active:scale-95 focus-visible:ring-2 focus-visible:ring-accent/40"
                    title="点击切换：天数 / 周数 / 月数"
                    aria-label={`${holidayParts.map((p) => `${p.num}${p.unit || ''}`).join(' ')}，点击切换单位`}
                    onClick={(e) => {
                      e.stopPropagation()
                      cycleCardUnit(holidayCardKey, nextHoliday.daysLeft)
                    }}
                  >
                    {holidayParts.map((part, idx) => (
                      <span key={`${part.num}-${idx}`} className="inline-flex items-baseline">
                        <span
                          className={`font-mono leading-[1] font-semibold tracking-[-0.03em] ${
                            part.num === '今天' ? 'text-[34px]' : 'text-[44px]'
                          }`}
                        >
                          {part.num}
                        </span>
                        {part.unit && (
                          <span className="ml-0.5 text-[13px] font-medium tracking-normal text-accent/75">
                            {part.unit}
                          </span>
                        )}
                      </span>
                    ))}
                  </button>
                )}

                <p
                  className="m-0 max-w-full text-[11.5px] leading-[1.55] text-[#9CA3AF] tabular-nums dark:text-[#7C8492]"
                  title={holidaySubtitle}
                >
                  {holidaySubtitle}
                </p>
              </article>
            )}
            {sorted.map(({ item, meta }) => {
              const cardMode = cardUnitOverrides[item.id] ?? displayMode
              const { parts } = formatSmartCountdownParts(meta.daysLeft, cardMode)
              const isToday = meta.status === 'today'
              const isPast = meta.status === 'past'
              const repeat = resolveItemRepeat(item)
              const repeatLabel = describeRepeat(item)
              const lead = repeatLabel ? `${repeatLabel} · ` : ''
              const targetText =
                repeat === 'yearly-lunar' || repeat === 'monthly'
                  ? formatSlashDate(meta.effectiveDate)
                  : describeTargetDate(meta.effectiveDate)
              const subtitle = isToday
                ? `${lead}就是今天 · ${targetText}`
                : `${lead}距 ${targetText} ${isPast ? '已经' : '还有'}`
              const ariaText = `${item.title}，${parts.map((p) => `${p.num}${p.unit || ''}`).join('')}，${subtitle}`

              return (
                <article
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openEdit(item)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openEdit(item)
                    }
                  }}
                  className={`group relative flex min-h-[196px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl bg-white px-4 pt-8 pb-7 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-16px_rgba(15,23,42,0.16)] outline-none transition-shadow duration-200 hover:shadow-[0_2px_6px_rgba(15,23,42,0.05),0_18px_36px_-18px_rgba(15,23,42,0.24)] focus-visible:ring-2 focus-visible:ring-accent/40 dark:bg-[#1D2129] dark:shadow-black/25 ${
                    item.pinned ? 'ring-1 ring-accent/25' : ''
                  }`}
                  aria-label={ariaText}
                >
                  {item.pinned && (
                    <span
                      className="absolute top-3 left-3 inline-flex text-accent"
                      title="已置顶"
                      aria-hidden="true"
                    >
                      <Pin size={12} fill="currentColor" />
                    </span>
                  )}

                  <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                    <button
                      type="button"
                      className={`inline-flex size-7 items-center justify-center rounded-full border-none bg-transparent p-0 outline-none transition-colors hover:bg-black/[0.05] focus-visible:ring-2 focus-visible:ring-accent/40 dark:hover:bg-white/[0.08] ${
                        item.pinned ? 'text-accent' : 'text-faint hover:text-ink'
                      }`}
                      title={item.pinned ? '取消置顶' : '置顶'}
                      aria-label={item.pinned ? `取消置顶 ${item.title}` : `置顶 ${item.title}`}
                      aria-pressed={item.pinned}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleTogglePin(item)
                      }}
                    >
                      <Pin size={13} fill={item.pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-7 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint outline-none transition-colors hover:bg-black/[0.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 dark:hover:bg-white/[0.08]"
                      title="编辑"
                      aria-label={`编辑 ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        openEdit(item)
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-7 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint outline-none transition-colors hover:bg-danger-soft hover:text-danger focus-visible:ring-2 focus-visible:ring-accent/40"
                      title="删除"
                      aria-label={`删除 ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDelete(item)
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  <div className="flex max-w-full min-w-0 items-center justify-center gap-2">
                    <span
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[17px] leading-none"
                      style={{ backgroundColor: softTint(item.color) }}
                      aria-hidden="true"
                    >
                      {item.emoji || '📅'}
                    </span>
                    <h2
                      className="m-0 min-w-0 truncate text-[13.5px] font-semibold tracking-[0.01em] text-ink"
                      title={item.title}
                    >
                      {item.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    className={`flex items-baseline justify-center gap-0.5 rounded-xl border-none bg-transparent px-3 py-1 whitespace-nowrap text-accent tabular-nums outline-none transition-all focus-visible:ring-2 focus-visible:ring-accent/40 ${
                      isToday ? 'cursor-default' : 'cursor-pointer hover:bg-accent-soft/75 active:scale-95'
                    }`}
                    title={isToday ? undefined : '点击切换：天数 / 周数 / 月数'}
                    aria-label={`${parts.map((p) => `${p.num}${p.unit || ''}`).join(' ')}${isToday ? '' : '，点击切换单位'}`}
                    onClick={(e) => {
                      if (isToday) return
                      e.stopPropagation()
                      cycleCardUnit(item.id, meta.daysLeft)
                    }}
                  >
                    {parts.map((part, idx) => (
                      <span key={`${part.num}-${idx}`} className="inline-flex items-baseline">
                        <span
                          className={`font-mono leading-[1] font-semibold tracking-[-0.03em] ${
                            part.num === '今天' ? 'text-[34px]' : 'text-[44px]'
                          }`}
                        >
                          {part.num}
                        </span>
                        {part.unit && (
                          <span className="ml-0.5 text-[13px] font-medium tracking-normal text-accent/75">
                            {part.unit}
                          </span>
                        )}
                      </span>
                    ))}
                  </button>

                  <p
                    className="m-0 max-w-full text-[11.5px] leading-[1.55] text-[#9CA3AF] tabular-nums dark:text-[#7C8492]"
                    title={subtitle}
                  >
                    {subtitle}
                  </p>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-[#0A0E16]/35 p-5 backdrop-blur-[2px] dark:bg-black/60"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeForm()
          }}
        >
          <div
            className="max-h-[calc(100vh-28px)] w-[min(440px,100%)] animate-modal-in overflow-y-auto rounded-2xl border border-black/[0.05] bg-white p-6 shadow-2xl dark:border-white/[0.08] dark:bg-[#1D2129]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="countdown-modal-title"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="countdown-modal-title"
                className="m-0 text-[15px] font-semibold tracking-[0.01em] text-ink"
              >
                {editingItem ? '编辑倒数日' : '新建倒数日'}
              </h2>
              <button
                type="button"
                className="inline-flex size-8 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint outline-none transition-colors hover:bg-black/[0.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 dark:hover:bg-white/[0.08]"
                aria-label="关闭"
                title="关闭"
                onClick={closeForm}
              >
                <X size={17} strokeWidth={1.9} />
              </button>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
              <label className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL}>标题</span>
                <input
                  className={INPUT_BASE}
                  type="text"
                  value={title}
                  maxLength={32}
                  placeholder="例如：妈妈的生日 / 项目上线"
                  autoFocus
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL}>{repeatType === 'yearly-lunar' ? '农历日期' : '目标日期'}</span>
                {repeatType === 'yearly-lunar' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative">
                        <select
                          className={`${INPUT_BASE} cursor-pointer appearance-none pr-8`}
                          value={lunarMonth}
                          aria-label="农历月份"
                          onChange={(e) => setLunarMonth(Number(e.target.value))}
                        >
                          {LUNAR_MONTH_LABELS.map((label, idx) => (
                            <option key={label} value={idx + 1}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={14}
                          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-faint"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="relative">
                        <select
                          className={`${INPUT_BASE} cursor-pointer appearance-none pr-8`}
                          value={lunarDay}
                          aria-label="农历日期"
                          onChange={(e) => setLunarDay(Number(e.target.value))}
                        >
                          {LUNAR_DAY_LABELS.map((label, idx) => (
                            <option key={label} value={idx + 1}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={14}
                          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-faint"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                    <p className="m-0 text-[11px] leading-[1.5] text-muted tabular-nums">
                      {lunarMeta
                        ? `农历${LUNAR_MONTH_LABELS[lunarMonth - 1]}${LUNAR_DAY_LABELS[lunarDay - 1]} · 下个公历日期 ${formatSlashDate(lunarMeta.effectiveDate)}`
                        : '请选择有效的农历日期'}
                    </p>
                  </>
                ) : (
                  <input
                    className={INPUT_BASE}
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                  />
                )}
              </div>

              <div className="flex min-w-0 items-center gap-3">
                <span className={`${FIELD_LABEL} w-10 shrink-0`}>图标</span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                  {COUNTDOWN_EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={`inline-flex size-8 items-center justify-center rounded-xl border-none p-0 text-[15px] leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        emoji === e
                          ? 'bg-accent/12 ring-1 ring-accent'
                          : 'bg-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
                      }`}
                      title={`选择 ${e}`}
                      aria-pressed={emoji === e}
                      onClick={() => setEmoji(emoji === e ? '' : e)}
                    >
                      {e}
                    </button>
                  ))}
                  <input
                    className="h-8 w-[72px] rounded-xl border border-transparent bg-[#F6F7F9] px-2 text-center text-[12px] text-ink transition-colors placeholder:text-faint focus:border-accent focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:focus:bg-white/[0.07]"
                    type="text"
                    value={emoji}
                    maxLength={8}
                    placeholder="自定义"
                    aria-label="自定义 Emoji"
                    onChange={(e) => setEmoji(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex min-w-0 items-center gap-3">
                <span className={`${FIELD_LABEL} w-10 shrink-0`}>主题色</span>
                <div className="inline-flex items-center gap-2.5" role="radiogroup" aria-label="倒数日主题色">
                  {MARK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`size-[22px] shrink-0 rounded-full border-none p-0 outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        color === c.hex
                          ? 'shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-ink)] dark:shadow-[0_0_0_2px_#1D2129,0_0_0_4px_#F1F3F5]'
                          : ''
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.label}
                      aria-label={c.label}
                      aria-pressed={color === c.hex}
                      onClick={() => setColor(c.hex)}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL}>循环方式</span>
                <div
                  className="grid grid-cols-4 gap-0.5 rounded-full bg-[#EEF0F3] p-[3px] dark:bg-white/[0.06]"
                  role="radiogroup"
                  aria-label="循环方式"
                >
                  {REPEAT_OPTIONS.map((option) => {
                    const active = repeatType === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={option.hint}
                        className={`inline-flex h-7 items-center justify-center rounded-full border-none px-1 text-[11.5px] whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
                          active
                            ? 'bg-white font-semibold text-accent shadow-sm dark:bg-[#2A2F3A]'
                            : 'bg-transparent font-medium text-muted hover:text-ink'
                        }`}
                        onClick={() => handleRepeatChange(option.id)}
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
                <span className="text-[10.5px] leading-[1.5] text-faint">
                  {REPEAT_OPTIONS.find((o) => o.id === repeatType)?.hint}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5">
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    className="size-4 shrink-0 cursor-pointer accent-accent"
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                  />
                  <span className="inline-flex items-baseline gap-1.5 text-[12.5px] font-medium whitespace-nowrap text-ink">
                    置顶显示
                    <small className="text-[10.5px] font-normal text-faint">优先展示</small>
                  </span>
                </label>
              </div>

              <div className="mt-1.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-full border-none bg-[#F1F3F6] px-5 text-[12.5px] font-medium text-ink outline-none transition-colors hover:bg-[#E7EAF0] focus-visible:ring-2 focus-visible:ring-accent/40 dark:bg-white/[0.07] dark:hover:bg-white/[0.11]"
                  onClick={closeForm}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center justify-center rounded-full border-none bg-accent px-6 text-[12.5px] font-medium text-white shadow-sm outline-none transition-colors hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {editingItem ? '保存修改' : '保存倒数日'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
