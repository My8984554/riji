import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Pencil, SlidersHorizontal, Timer, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { getDayDetailMeta } from '../../services/calendarEngine'
import { MARK_COLORS, QUICK_EMOJIS } from '../../services/db'
import { playCheckTick } from '../../services/sound'
import {
  computeCountdownMeta,
  doesCountdownHitDate,
  formatTimeClock,
  getMonthKey,
  getTodayKey
} from '../../utils/date'
import type { CountdownDay, CountdownMeta, MarkItem } from '../../types/riji'

interface HitInfo {
  item: CountdownDay
  meta: CountdownMeta
  anniversary: number | null
}

const BTN_SM_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border whitespace-nowrap transition-colors'
const BTN_SM_GHOST = `${BTN_SM_BASE} h-8 border-none bg-[#F1F3F6] px-3.5 text-[12px] font-medium text-ink hover:bg-[#E7EAF0] dark:bg-white/[0.07] dark:hover:bg-white/[0.11]`
const BTN_SM_PRIMARY = `${BTN_SM_BASE} h-8 border-none bg-accent px-4 text-[12px] font-medium text-white shadow-sm hover:bg-accent-hover`
const MINI_BTN =
  'inline-flex h-6 shrink-0 items-center gap-[3px] rounded-full border-none px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors'

interface DayDetailPanelProps {
  open: boolean
  focusTick?: number
  onClose: () => void
}

export default function DayDetailPanel({ open, focusTick = 0, onClose }: DayDetailPanelProps) {
  const {
    selectedDateKey,
    marksByMonth,
    addOrUpdateMark,
    removeMark,
    pomodorosByMonth,
    countdowns,
    pomodoro,
    setActiveTab,
    startPomodoro,
    startPomodoroForTodo,
    openQuickTodo,
    settings,
    pushToast
  } = useApp()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [color, setColor] = useState<string>(MARK_COLORS[0].hex)
  const [emoji, setEmoji] = useState('')
  const [justCheckedId, setJustCheckedId] = useState<string | null>(null)
  const checkTimerRef = useRef<number | null>(null)
  const quickInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (checkTimerRef.current !== null) window.clearTimeout(checkTimerRef.current)
    }
  }, [])

  const meta = useMemo(() => getDayDetailMeta(selectedDateKey), [selectedDateKey])
  const todayKey = getTodayKey()
  const monthKey = getMonthKey(selectedDateKey)
  const marks = marksByMonth[monthKey]?.[selectedDateKey] ?? []
  const records = useMemo(
    () =>
      [...(pomodorosByMonth[monthKey]?.[selectedDateKey] ?? [])].sort(
        (a, b) => a.completedAt - b.completedAt
      ),
    [pomodorosByMonth, monthKey, selectedDateKey]
  )

  const hits = useMemo<HitInfo[]>(() => {
    const selectedYear = Number(selectedDateKey.slice(0, 4))
    return countdowns
      .filter((cd) => doesCountdownHitDate(cd, selectedDateKey))
      .map((cd) => {
        const origYear = Number(String(cd.targetDate).slice(0, 4))
        const anniversary =
          cd.repeatYearly && origYear > 0 && selectedYear > origYear
            ? selectedYear - origYear
            : null
        return { item: cd, meta: computeCountdownMeta(cd, todayKey), anniversary }
      })
  }, [countdowns, selectedDateKey, todayKey])

  const totalFocusMin = records.reduce((sum, rec) => sum + (Number(rec.durationMin) || 0), 0)
  const doneCount = marks.filter((m) => m.done === true).length
  const sortedMarks = useMemo(
    () => [...marks].sort((a, b) => Number(a.done === true) - Number(b.done === true)),
    [marks]
  )

  // 切换日期时收起并重置表单，避免跨日期误写
  useEffect(() => {
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
  }, [selectedDateKey])

  // 点击日历日期后自动聚焦快捷输入框；编辑模式下不抢焦点
  useEffect(() => {
    if (open && focusTick > 0 && !editingId) quickInputRef.current?.focus()
  }, [open, focusTick, editingId, selectedDateKey])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [open, onClose])

  if (!open) return null

  const closeForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
  }

  const toggleOptions = () => {
    if (!formOpen) {
      setFormOpen(true)
      return
    }
    setFormOpen(false)
    if (editingId) closeForm()
  }

  const openEdit = (mark: MarkItem) => {
    setEditingId(mark.id)
    setTitle(mark.title)
    setNote(mark.note || '')
    setColor(mark.color || MARK_COLORS[0].hex)
    setEmoji(mark.emoji || '')
    setFormOpen(true)
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      if (formOpen || editingId) pushToast('请先填写待办标题', 'warning')
      quickInputRef.current?.focus()
      return
    }
    addOrUpdateMark(selectedDateKey, {
      ...(editingId ? { id: editingId } : {}),
      title: cleanTitle,
      note: note.trim() || undefined,
      color,
      emoji: emoji.trim() || undefined,
      ...(editingId ? {} : { done: false })
    })
    pushToast(editingId ? '已更新待办' : '已添加待办', 'success')
    closeForm()
    quickInputRef.current?.focus()
  }

  const handleToggleDone = (mark: MarkItem) => {
    const nextDone = !mark.done
    addOrUpdateMark(selectedDateKey, { ...mark, done: nextDone })
    setJustCheckedId(mark.id)
    if (checkTimerRef.current !== null) window.clearTimeout(checkTimerRef.current)
    checkTimerRef.current = window.setTimeout(() => setJustCheckedId(null), 320)
    if (nextDone && settings.pomodoro.soundEnabled) playCheckTick()
  }

  const handleDeleteMark = (mark: MarkItem) => {
    removeMark(selectedDateKey, mark.id)
    pushToast('已删除待办', 'info')
  }

  const handleOpenCountdown = () => {
    setActiveTab('countdown')
  }

  const handleStartPomodoro = () => {
    setActiveTab('pomodoro')
    if (pomodoro.status === 'idle') startPomodoro()
  }

  const yiItems = (meta.yi ?? []).slice(0, 8)
  const jiItems = (meta.ji ?? []).slice(0, 8)

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/30 p-4 backdrop-blur-[2px] dark:bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="当日详情"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[82vh] w-[640px] max-w-[94vw] animate-modal-in flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#1A1E26]">
        <div className="grid min-h-0 flex-1 grid-cols-[248px_1fr] overflow-hidden max-[620px]:grid-cols-1 max-[620px]:overflow-y-auto">
          {/* 左栏：日期 / 农历 / 黄历 / 倒数日 / 番茄 */}
          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-r border-black/[0.06] bg-[#FAFAFB] p-4 dark:border-white/[0.06] dark:bg-[#15181F] max-[620px]:border-r-0 max-[620px]:border-b">
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
                  <h2 className="m-0 text-[20px] leading-none font-semibold tracking-[0.01em] text-ink tabular-nums">
                    {meta.solarLabel}
                  </h2>
                  <span className="text-xs text-muted">{meta.weekdayLabel}</span>
                </div>
                <span
                  className={`inline-flex h-5 shrink-0 items-center rounded-full border px-2 text-[10.5px] font-semibold whitespace-nowrap tabular-nums ${
                    meta.offsetFromToday === 0
                      ? 'border-transparent bg-accent-soft text-accent'
                      : 'border-transparent bg-[#F1F2F5] text-muted dark:bg-white/[0.06]'
                  }`}
                >
                  {meta.offsetLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-[5px] text-[11.5px] leading-[1.45] text-muted">
                <span>{meta.lunarFullLabel}</span>
                <span className="text-faint">·</span>
                <span>{meta.ganzhiLabel}</span>
              </div>
              {(meta.holidayBadge || meta.solarTerm || meta.festivals.length > 0) && (
                <div className="mt-px flex flex-wrap items-center gap-1">
                  {meta.holidayBadge && (
                    <span
                      className={`inline-flex h-[18px] items-center justify-center rounded-[5px] px-1.5 text-[10px] leading-none font-bold whitespace-nowrap ${
                        meta.holidayBadge === '休'
                          ? 'bg-rest-soft text-rest'
                          : 'bg-work-soft text-work'
                      }`}
                    >
                      {meta.holidayBadge}
                      {meta.holidayName ? ` ${meta.holidayName}` : ''}
                    </span>
                  )}
                  {meta.solarTerm && (
                    <span className="inline-flex h-[18px] items-center rounded-[5px] bg-accent-soft px-1.5 text-[10px] font-semibold whitespace-nowrap text-accent">
                      {meta.solarTerm}
                    </span>
                  )}
                  {meta.festivals
                    .filter((name) => name !== meta.holidayName)
                    .map((name) => (
                      <span
                        key={name}
                        className="inline-flex h-[18px] items-center rounded-[5px] bg-rest-soft px-1.5 text-[10px] font-semibold whitespace-nowrap text-rest"
                      >
                        {name}
                      </span>
                    ))}
                </div>
              )}
            </div>

            <section
              className="flex min-w-0 flex-col gap-2 rounded-xl bg-white px-3 py-2.5 ring-1 ring-black/[0.05] dark:bg-white/[0.04] dark:ring-white/[0.06]"
              aria-label="黄历宜忌"
            >
              <div className="flex min-w-0 items-start gap-1.5">
                <span className="mt-px inline-flex h-[17px] shrink-0 items-center rounded-[5px] bg-emerald-500/12 px-1.5 text-[10px] leading-none font-semibold text-emerald-700 dark:text-emerald-300">
                  宜
                </span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] leading-[1.55] text-muted">
                  {yiItems.length > 0 ? (
                    yiItems.map((item) => <span key={item}>{item}</span>)
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </span>
              </div>
              <div className="flex min-w-0 items-start gap-1.5">
                <span className="mt-px inline-flex h-[17px] shrink-0 items-center rounded-[5px] bg-rose-500/12 px-1.5 text-[10px] leading-none font-semibold text-rose-700 dark:text-rose-300">
                  忌
                </span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] leading-[1.55] text-muted">
                  {jiItems.length > 0 ? (
                    jiItems.map((item) => <span key={item}>{item}</span>)
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </span>
              </div>
            </section>

            {hits.length > 0 && (
              <section className="flex min-w-0 flex-col gap-1.5" aria-label="当日倒数日">
                {hits.map(({ item, meta: cdMeta, anniversary }) => (
                  <button
                    key={item.id}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-xl border-l-[3px] bg-white px-2.5 py-2 text-left ring-1 ring-black/[0.05] transition-colors hover:bg-[#F4F5F8] dark:bg-white/[0.04] dark:ring-white/[0.06] dark:hover:bg-white/[0.07]"
                    style={{ borderLeftColor: item.color || 'var(--color-accent)' }}
                    onClick={handleOpenCountdown}
                    title="查看倒数日"
                  >
                    <span className="shrink-0 text-[14px] leading-none">{item.emoji || '📌'}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[11.5px] font-semibold text-ink">
                        {item.title}
                      </span>
                      <span className="flex flex-wrap items-center gap-[5px] text-[10px] text-muted tabular-nums">
                        {anniversary !== null && (
                          <span className="inline-flex h-4 items-center rounded-full bg-accent-soft px-1.5 text-[9.5px] font-semibold text-accent">
                            第 {anniversary} 周年
                          </span>
                        )}
                        <span>{cdMeta.label}</span>
                      </span>
                    </span>
                  </button>
                ))}
              </section>
            )}

            <section className="flex min-w-0 flex-col gap-1.5" aria-label="当日专注记录">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="m-0 text-xs font-semibold tracking-[0.02em] whitespace-nowrap text-ink">
                  番茄专注
                </h3>
                <span className="inline-flex h-5 items-center rounded-full bg-accent-soft px-2 text-[10.5px] font-medium whitespace-nowrap text-accent tabular-nums">
                  {records.length} 次 · {totalFocusMin}m
                </span>
              </div>
              <button
                type="button"
                className={`${MINI_BTN} w-full justify-center bg-accent-soft text-accent hover:bg-accent/15`}
                onClick={handleStartPomodoro}
                title="前往番茄钟并开始专注"
              >
                <Timer size={12} />
                开启番茄
              </button>
              {records.length === 0 ? (
                <p className="m-0 rounded-xl bg-white px-3 py-2.5 text-center text-[11px] leading-[1.6] text-faint ring-1 ring-black/[0.05] dark:bg-white/[0.04] dark:ring-white/[0.06]">
                  这一天还没有专注记录
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {records.map((rec) => (
                    <li
                      key={rec.id}
                      className="flex items-center gap-1.5 rounded-lg bg-white px-2 py-1.5 text-[10.5px] ring-1 ring-black/[0.05] dark:bg-white/[0.04] dark:ring-white/[0.06]"
                    >
                      <span className="shrink-0 font-mono text-[10.5px] font-semibold text-accent tabular-nums">
                        {formatTimeClock(rec.completedAt)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-ink">{rec.tag}</span>
                      <span className="shrink-0 text-[10px] whitespace-nowrap text-muted tabular-nums">
                        {rec.durationMin}m
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>

          {/* 右栏：当日待办录入与管理 */}
          <section className="flex min-h-0 flex-col overflow-hidden bg-white p-4 dark:bg-[#1A1E26]">
            <div className="flex min-w-0 shrink-0 items-center gap-1.5">
              <h3 className="m-0 text-[14px] font-semibold tracking-[0.02em] whitespace-nowrap text-ink">
                当日待办
              </h3>
              <span
                className="inline-flex h-5 items-center rounded-full bg-accent-soft px-2 text-[10.5px] font-semibold whitespace-nowrap text-accent tabular-nums"
                title="已完成 / 总数"
              >
                {doneCount > 0 ? `${doneCount}/${marks.length}` : `${marks.length} 项`}
              </span>
              <span className="flex-1" />
              <button
                type="button"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-none bg-black/[0.045] p-0 text-muted outline-none transition-colors hover:bg-black/[0.1] hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 dark:bg-white/[0.07] dark:hover:bg-white/[0.14]"
                title="关闭面板 (Esc)"
                aria-label="关闭当日详情"
                onClick={() => onClose?.()}
              >
                <X size={15} strokeWidth={2.1} />
              </button>
            </div>

            <form className="mt-2.5 flex min-w-0 shrink-0 flex-col gap-2" onSubmit={handleSubmit}>
              <div className="flex min-w-0 items-center gap-1 rounded-xl border border-black/[0.06] bg-[#F6F7F9] py-1 pr-1 pl-3 transition-colors focus-within:border-accent focus-within:bg-white dark:border-white/[0.08] dark:bg-white/[0.04] dark:focus-within:bg-[#1D2129]">
                <input
                  ref={quickInputRef}
                  className="h-7 min-w-0 flex-1 border-none bg-transparent text-xs text-ink outline-none placeholder:text-faint"
                  type="text"
                  value={title}
                  maxLength={40}
                  placeholder={`添加 ${meta.shortSolarLabel} 待办或标记，Enter 保存…`}
                  aria-label="待办标题"
                  onChange={(e) => setTitle(e.target.value)}
                />
                <button
                  type="button"
                  className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md border-none p-0 transition-colors ${
                    formOpen
                      ? 'bg-accent-soft text-accent'
                      : 'bg-transparent text-faint hover:bg-active hover:text-ink'
                  }`}
                  title="展开颜色 / Emoji / 备注选项"
                  aria-label="展开颜色 / Emoji / 备注选项"
                  aria-expanded={formOpen}
                  onClick={toggleOptions}
                >
                  <SlidersHorizontal size={12} />
                </button>
                <button
                  type="submit"
                  className={`inline-flex h-6 shrink-0 items-center justify-center rounded-lg border-none px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    title.trim()
                      ? 'bg-accent text-white shadow-sm hover:bg-accent-hover'
                      : 'bg-black/[0.05] text-faint dark:bg-white/[0.07]'
                  }`}
                  title={editingId ? '保存修改' : '添加待办'}
                >
                  {editingId ? '保存' : '添加'}
                </button>
              </div>

              {formOpen && (
                <div className="flex animate-banner-in flex-col gap-2 rounded-xl bg-[#F6F7F9] p-3 dark:bg-white/[0.04]">
                  {editingId && (
                    <span className="text-[10.5px] font-medium text-accent">正在编辑待办</span>
                  )}
                  <textarea
                    className="max-h-[92px] min-h-[46px] w-full resize-y rounded-xl border border-black/[0.06] bg-white px-2.5 py-1.5 text-xs leading-[1.5] text-ink transition-colors placeholder:text-faint focus:border-accent focus:outline-none dark:border-white/[0.08] dark:bg-[#1D2129]"
                    value={note}
                    maxLength={200}
                    placeholder="备注（可选，最多 200 字）"
                    aria-label="待办备注"
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-[34px] shrink-0 text-[10.5px] font-semibold tracking-[0.02em] text-faint">
                      颜色
                    </span>
                    <div
                      className="inline-flex flex-wrap items-center gap-[7px]"
                      role="radiogroup"
                      aria-label="待办颜色"
                    >
                      {MARK_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`size-[17px] shrink-0 rounded-full border-none p-0 transition-transform hover:scale-110 ${
                            color === c.hex
                              ? 'shadow-[0_0_0_2px_var(--color-surface),0_0_0_3.5px_var(--color-ink)]'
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
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-[34px] shrink-0 text-[10.5px] font-semibold tracking-[0.02em] text-faint">
                      Emoji
                    </span>
                    <div className="flex min-w-0 flex-wrap items-center gap-0.5">
                      {QUICK_EMOJIS.map((e) => (
                        <button
                          key={e}
                          type="button"
                          className={`inline-flex size-[23px] items-center justify-center rounded-md border p-0 text-[13px] leading-none transition-colors ${
                            emoji === e
                              ? 'border-accent bg-accent-soft'
                              : 'border-transparent bg-transparent hover:bg-hover'
                          }`}
                          title={`选择 ${e}`}
                          aria-pressed={emoji === e}
                          onClick={() => setEmoji(emoji === e ? '' : e)}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-1.5">
                    <input
                      className="h-7 min-w-0 flex-1 rounded-lg border border-black/[0.06] bg-white px-2 text-xs text-ink transition-colors placeholder:text-faint focus:border-accent focus:outline-none dark:border-white/[0.08] dark:bg-[#1D2129]"
                      type="text"
                      value={emoji}
                      maxLength={8}
                      placeholder="或直接输入/粘贴自定义 Emoji"
                      aria-label="自定义 Emoji"
                      onChange={(e) => setEmoji(e.target.value)}
                    />
                    {emoji && (
                      <button
                        type="button"
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border-none bg-transparent p-0 text-faint transition-colors hover:bg-active hover:text-ink"
                        title="清除 Emoji"
                        aria-label="清除 Emoji"
                        onClick={() => setEmoji('')}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <div className="mt-px flex justify-end gap-1.5">
                    <button type="button" className={BTN_SM_GHOST} onClick={closeForm}>
                      取消
                    </button>
                    <button type="submit" className={BTN_SM_PRIMARY}>
                      {editingId ? '保存修改' : '保存待办'}
                    </button>
                  </div>
                </div>
              )}
            </form>

            <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
              {marks.length === 0 ? (
                <p className="m-0 rounded-xl bg-[#F6F7F9] px-3 py-4 text-center text-[11.5px] leading-[1.6] text-faint dark:bg-white/[0.04]">
                  这一天还没有待办，在上方输入后按 Enter 随手记下一件小事吧。
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-[5px] p-0">
                  {sortedMarks.map((mark) => {
                    const isDone = mark.done === true
                    const accent = mark.color || 'var(--color-accent)'
                    const checkPopping = justCheckedId === mark.id
                    return (
                      <li
                        key={mark.id}
                        className="group flex items-start gap-2 rounded-xl bg-[#F6F7F9] px-3 py-2 transition-colors hover:bg-[#EFF1F4] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]"
                        onDoubleClick={(e) => {
                          e.stopPropagation()
                          openQuickTodo(selectedDateKey, mark)
                        }}
                      >
                        <div className="flex shrink-0 items-center gap-1 pt-px">
                          <button
                            type="button"
                            className={`inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] p-0 transition-colors ${
                              isDone
                                ? 'border-transparent text-white'
                                : 'border-solid bg-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.06]'
                            } ${checkPopping ? 'animate-check-pop' : ''}`}
                            style={isDone ? { backgroundColor: accent } : { borderColor: accent }}
                            title={isDone ? '标记为未完成' : '标记为已完成'}
                            aria-label={
                              isDone
                                ? `标记「${mark.title}」为未完成`
                                : `标记「${mark.title}」为已完成`
                            }
                            aria-pressed={isDone}
                            onClick={() => handleToggleDone(mark)}
                          >
                            {isDone && <Check size={11} strokeWidth={3} />}
                          </button>
                          {mark.emoji && (
                            <span className={`text-sm leading-none ${isDone ? 'opacity-50' : ''}`}>
                              {mark.emoji}
                            </span>
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-px">
                          <span
                            className={`text-[12.5px] leading-[1.45] font-medium [overflow-wrap:anywhere] ${
                              isDone ? 'text-faint line-through' : 'text-ink'
                            }`}
                          >
                            {mark.title}
                          </span>
                          {mark.note && (
                            <span
                              className={`line-clamp-2 text-[11px] leading-[1.45] ${
                                isDone ? 'text-faint' : 'text-muted'
                              }`}
                              title={mark.note}
                            >
                              {mark.note}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                          <button
                            type="button"
                            className="inline-flex size-[22px] items-center justify-center rounded-md border-none bg-transparent p-0 text-faint transition-colors hover:bg-accent-soft hover:text-accent"
                            title="以此待办开启番茄专注"
                            aria-label={`以「${mark.title}」开启番茄专注`}
                            onClick={() => startPomodoroForTodo(mark.title)}
                          >
                            <Timer size={12} />
                          </button>
                          <button
                            type="button"
                            className="inline-flex size-[22px] items-center justify-center rounded-md border-none bg-transparent p-0 text-faint transition-colors hover:bg-active hover:text-ink"
                            title="编辑待办"
                            aria-label="编辑待办"
                            onClick={() => openEdit(mark)}
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            className="inline-flex size-[22px] items-center justify-center rounded-md border-none bg-transparent p-0 text-faint transition-colors hover:bg-danger-soft hover:text-danger"
                            title="删除待办"
                            aria-label="删除待办"
                            onClick={() => handleDeleteMark(mark)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
