import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { MoreHorizontal, Pencil, Pin, Plus, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { getDayDetailMeta } from '../../services/calendarEngine'
import { MARK_COLORS } from '../../services/db'
import { computeCountdownMeta, formatSmartCountdownParts, getTodayKey } from '../../utils/date'
import type { CountdownDay, CountdownMeta } from '../../types/riji'

const COUNTDOWN_EMOJIS = ['🎂', '🎉', '💕', '💍', '✈️', '🎓', '🏖️', '🎯', '🏮', '📚', '🌟', '🎁']

const FILTERS: ReadonlyArray<{ id: 'all' | 'upcoming' | 'past'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'upcoming', label: '进行中' },
  { id: 'past', label: '已过去' }
]

const FIELD_LABEL = 'text-[11px] font-medium tracking-[0.02em] text-muted'
const INPUT_BASE =
  'h-10 w-full rounded-xl border border-transparent bg-[#F6F7F9] px-3.5 text-[13px] text-ink transition-colors placeholder:text-faint hover:bg-[#EFF1F4] focus:border-[#4772FA] focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:hover:bg-white/[0.07] dark:focus:bg-white/[0.07]'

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
    if (detail.holidayBadge) return `${lunarBare} (${slash})`
  } catch {
    /* 忽略异常日期，回退为纯公历 */
  }
  return slash
}

function softTint(hex?: string): string {
  const safe = hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#4772FA'
  return `${safe}1F`
}

export default function CountdownView() {
  const { countdowns, addOrUpdateCountdown, removeCountdown, togglePinCountdown, pushToast } = useApp()

  const todayKey = getTodayKey()
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'past'>('all')
  const [displayMode, setDisplayMode] = useState<'smart' | 'days'>('smart')

  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<CountdownDay | null>(null)
  const [title, setTitle] = useState('')
  const [targetDate, setTargetDate] = useState<string>(todayKey)
  const [emoji, setEmoji] = useState('')
  const [color, setColor] = useState<string>(MARK_COLORS[0].hex)
  const [repeatYearly, setRepeatYearly] = useState(false)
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
    setRepeatYearly(false)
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
    setRepeatYearly(item.repeatYearly)
    setPinned(item.pinned)
    setFormOpen(true)
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      pushToast('请先填写倒数日标题', 'warning')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      pushToast('请选择有效的目标日期', 'warning')
      return
    }
    addOrUpdateCountdown({
      ...(editingItem ? { id: editingItem.id, createdAt: editingItem.createdAt } : {}),
      title: cleanTitle,
      targetDate,
      emoji: emoji.trim() || undefined,
      color,
      repeatYearly,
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

  const toggleDisplayMode = () => {
    setDisplayMode((prev) => {
      const next = prev === 'smart' ? 'days' : 'smart'
      pushToast(next === 'smart' ? '已切换为智能月 / 周 / 天展示' : '已切换为纯天数展示', 'info')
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
                  className={`inline-flex h-7 items-center rounded-full border-none px-3 text-[11.5px] whitespace-nowrap transition-colors ${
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
            className="inline-flex size-8 items-center justify-center rounded-full text-[#4772FA] transition-colors hover:bg-[#4772FA]/10"
            title="新建倒数日"
            aria-label="新建倒数日"
            onClick={openCreate}
          >
            <Plus size={19} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.07]"
            title={`当前：${displayMode === 'smart' ? '智能月 / 周 / 天格式' : '纯天数格式'}，点击切换`}
            aria-label={displayMode === 'smart' ? '切换为纯天数展示' : '切换为智能展示'}
            onClick={toggleDisplayMode}
          >
            <MoreHorizontal size={19} strokeWidth={2} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-7">
        {sorted.length === 0 ? (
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
              <rect x="16" y="10" width="72" height="16" rx="8" className="fill-[#4772FA]/15" />
              <circle cx="30" cy="18" r="2" className="fill-[#4772FA]" />
              <circle cx="40" cy="18" r="2" className="fill-[#4772FA]/40" />
              <rect x="28" y="36" width="34" height="6" rx="3" className="fill-[#DCE3F8] dark:fill-white/[0.12]" />
              <rect x="28" y="48" width="48" height="6" rx="3" className="fill-[#E9EDF9] dark:fill-white/[0.08]" />
              <circle cx="78" cy="56" r="13" className="fill-[#4772FA]" />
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
                className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#4772FA] px-5 text-[12.5px] font-medium text-white shadow-sm transition-colors hover:bg-[#3A63E8]"
                onClick={openCreate}
              >
                <Plus size={15} strokeWidth={2.2} />
                新建倒数日
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {sorted.map(({ item, meta }) => {
              const { parts } = formatSmartCountdownParts(meta.daysLeft, displayMode)
              const isToday = meta.status === 'today'
              const isPast = meta.status === 'past'
              const targetText = describeTargetDate(meta.effectiveDate)
              const subtitle = isToday
                ? `就是今天 · ${targetText}`
                : `距离 ${targetText} ${isPast ? '已经' : '还有'}`
              const ariaText = `${item.title}，${parts.map((p) => `${p.num}${p.unit || ''}`).join('')}，${subtitle}`

              return (
                <article
                  key={item.id}
                  className={`group relative flex min-h-[196px] flex-col items-center justify-center gap-3 rounded-2xl bg-white px-4 pt-8 pb-7 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-16px_rgba(15,23,42,0.16)] transition-shadow duration-200 hover:shadow-[0_2px_6px_rgba(15,23,42,0.05),0_18px_36px_-18px_rgba(15,23,42,0.24)] dark:bg-[#1D2129] dark:shadow-black/25 ${
                    item.pinned ? 'ring-1 ring-[#4772FA]/25' : ''
                  }`}
                  aria-label={ariaText}
                >
                  {item.pinned && (
                    <span
                      className="absolute top-3 left-3 inline-flex text-[#4772FA]"
                      title="已置顶"
                      aria-hidden="true"
                    >
                      <Pin size={12} fill="currentColor" />
                    </span>
                  )}

                  <div className="absolute top-2.5 right-2.5 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      className={`inline-flex size-7 items-center justify-center rounded-full border-none bg-transparent p-0 transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.08] ${
                        item.pinned ? 'text-[#4772FA]' : 'text-faint hover:text-ink'
                      }`}
                      title={item.pinned ? '取消置顶' : '置顶'}
                      aria-label={item.pinned ? `取消置顶 ${item.title}` : `置顶 ${item.title}`}
                      aria-pressed={item.pinned}
                      onClick={() => handleTogglePin(item)}
                    >
                      <Pin size={13} fill={item.pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-7 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.08]"
                      title="编辑"
                      aria-label={`编辑 ${item.title}`}
                      onClick={() => openEdit(item)}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-7 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint transition-colors hover:bg-danger-soft hover:text-danger"
                      title="删除"
                      aria-label={`删除 ${item.title}`}
                      onClick={() => handleDelete(item)}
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

                  <div
                    className="flex items-baseline justify-center gap-0.5 whitespace-nowrap text-[#4772FA] tabular-nums"
                    aria-label={parts.map((p) => `${p.num}${p.unit || ''}`).join(' ')}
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
                          <span className="ml-0.5 text-[13px] font-medium tracking-normal text-[#4772FA]/75">
                            {part.unit}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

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
            className="w-[min(440px,100%)] animate-modal-in rounded-2xl border border-black/[0.05] bg-white p-6 shadow-2xl dark:border-white/[0.08] dark:bg-[#1D2129]"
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
                className="inline-flex size-8 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.08]"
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

              <label className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL}>目标日期</span>
                <input
                  className={INPUT_BASE}
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </label>

              <div className="flex min-w-0 items-center gap-3">
                <span className={`${FIELD_LABEL} w-10 shrink-0`}>图标</span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                  {COUNTDOWN_EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={`inline-flex size-8 items-center justify-center rounded-xl border-none p-0 text-[15px] leading-none transition-colors ${
                        emoji === e
                          ? 'bg-[#4772FA]/12 ring-1 ring-[#4772FA]'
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
                    className="h-8 w-[72px] rounded-xl border border-transparent bg-[#F6F7F9] px-2 text-center text-[12px] text-ink transition-colors placeholder:text-faint focus:border-[#4772FA] focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:focus:bg-white/[0.07]"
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
                      className={`size-[22px] shrink-0 rounded-full border-none p-0 transition-transform hover:scale-110 ${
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

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5">
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    className="size-4 shrink-0 cursor-pointer accent-[#4772FA]"
                    type="checkbox"
                    checked={repeatYearly}
                    onChange={(e) => setRepeatYearly(e.target.checked)}
                  />
                  <span className="inline-flex items-baseline gap-1.5 text-[12.5px] font-medium whitespace-nowrap text-ink">
                    每年循环
                    <small className="text-[10.5px] font-normal text-faint">生日 / 纪念日每年重复</small>
                  </span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    className="size-4 shrink-0 cursor-pointer accent-[#4772FA]"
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
                  className="inline-flex h-9 items-center justify-center rounded-full border-none bg-[#F1F3F6] px-5 text-[12.5px] font-medium text-ink transition-colors hover:bg-[#E7EAF0] dark:bg-white/[0.07] dark:hover:bg-white/[0.11]"
                  onClick={closeForm}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center justify-center rounded-full border-none bg-[#4772FA] px-6 text-[12.5px] font-medium text-white shadow-sm transition-colors hover:bg-[#3A63E8]"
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
