import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Pencil, Plus, Timer, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { getDayDetailMeta } from '../../services/calendarEngine'
import { MARK_COLORS, QUICK_EMOJIS } from '../../services/db'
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
const BTN_SM_PRIMARY = `${BTN_SM_BASE} h-8 border-none bg-[#4772FA] px-4 text-[12px] font-medium text-white shadow-sm hover:bg-[#3A63E8]`
const INPUT_BASE =
  'w-full rounded-xl border border-black/[0.06] bg-white text-ink transition-colors placeholder:text-faint focus:border-[#4772FA] focus:outline-none dark:border-white/[0.08] dark:bg-[#1D2129]'
const MINI_BTN =
  'inline-flex h-6 shrink-0 items-center gap-[3px] rounded-full border-none px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors'

export default function DayDetailPanel() {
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
    pushToast
  } = useApp()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [color, setColor] = useState<string>(MARK_COLORS[0].hex)
  const [emoji, setEmoji] = useState('')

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

  // 切换日期时收起并重置表单，避免跨日期误写
  useEffect(() => {
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
  }, [selectedDateKey])

  const closeForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
  }

  const openCreate = () => {
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
    setFormOpen(true)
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
      pushToast('请先填写标记标题', 'warning')
      return
    }
    addOrUpdateMark(selectedDateKey, {
      ...(editingId ? { id: editingId } : {}),
      title: cleanTitle,
      note: note.trim() || undefined,
      color,
      emoji: emoji.trim() || undefined
    })
    pushToast(editingId ? '已更新标记' : '已添加标记', 'success')
    closeForm()
  }

  const handleDeleteMark = (mark: MarkItem) => {
    removeMark(selectedDateKey, mark.id)
    pushToast('已删除标记', 'info')
  }

  const handleOpenCountdown = () => {
    setActiveTab('countdown')
  }

  const handleStartPomodoro = () => {
    setActiveTab('pomodoro')
    if (pomodoro.status === 'idle') startPomodoro()
  }

  return (
    <aside
      className="flex min-h-0 min-w-0 flex-[0.37] shrink-0 flex-col overflow-hidden border-l border-black/[0.06] bg-white dark:border-white/[0.06] dark:bg-[#161920]"
      aria-label="当日详情"
    >
      <header className="flex shrink-0 flex-col gap-1 border-b border-black/[0.05] px-5 pt-3.5 pb-3 dark:border-white/[0.06]">
        <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
          <h2 className="m-0 text-[16px] font-semibold tracking-[0.01em] text-ink tabular-nums">
            {meta.solarLabel}
          </h2>
          <span className="text-xs text-muted">{meta.weekdayLabel}</span>
          <span
            className={`ml-auto inline-flex h-5 items-center rounded-full border px-2 text-[10.5px] font-semibold whitespace-nowrap tabular-nums ${
              meta.offsetFromToday === 0
                ? 'border-transparent bg-[#4772FA]/10 text-[#4772FA]'
                : 'border-transparent bg-[#F3F4F7] text-muted dark:bg-white/[0.06]'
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
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-4">
        {hits.length > 0 && (
          <section className="flex min-w-0 flex-col gap-[7px]" aria-label="当日倒数日">
            <div className="flex flex-col gap-[5px]">
              {hits.map(({ item, meta: cdMeta, anniversary }) => (
                <button
                  key={item.id}
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-xl border-l-[3px] bg-[#F6F7F9] px-3 py-2.5 text-left transition-colors hover:bg-[#EFF1F4] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]"
                  style={{ borderLeftColor: item.color || 'var(--color-accent)' }}
                  onClick={handleOpenCountdown}
                  title="查看倒数日"
                >
                  <span className="shrink-0 text-[15px] leading-none">{item.emoji || '📌'}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-xs font-semibold text-ink">{item.title}</span>
                    <span className="flex flex-wrap items-center gap-[5px] text-[10.5px] text-muted tabular-nums">
                      {anniversary !== null && (
                        <span className="inline-flex h-4 items-center rounded-full bg-[#4772FA]/10 px-1.5 text-[9.5px] font-semibold text-[#4772FA]">
                          第 {anniversary} 周年
                        </span>
                      )}
                      <span>{cdMeta.label}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="flex min-w-0 flex-col gap-[7px]" aria-label="当日标记">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="m-0 text-xs font-semibold tracking-[0.02em] whitespace-nowrap text-ink">
              当日标记
              <span className="font-medium text-faint tabular-nums">（{marks.length}）</span>
            </h3>
            <span className="flex-1" />
            {!formOpen && (
              <button
                type="button"
                className={`${MINI_BTN} bg-[#F1F3F6] text-muted hover:bg-[#E7EAF0] hover:text-ink dark:bg-white/[0.07] dark:hover:bg-white/[0.11]`}
                onClick={openCreate}
                title="添加标记"
              >
                <Plus size={12} />
                添加
              </button>
            )}
          </div>

          {formOpen && (
            <form
              className="flex animate-banner-in flex-col gap-2 rounded-xl bg-[#F6F7F9] p-3 dark:bg-white/[0.04]"
              onSubmit={handleSubmit}
            >
              <input
                className={`${INPUT_BASE} h-8 px-2.5 text-xs`}
                type="text"
                value={title}
                maxLength={40}
                placeholder="短标题，例如：晨跑 5 公里（必填）"
                aria-label="标记标题"
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                className="max-h-[92px] min-h-[46px] w-full resize-y rounded-xl border border-black/[0.06] bg-white px-2.5 py-1.5 text-xs leading-[1.5] text-ink transition-colors placeholder:text-faint focus:border-[#4772FA] focus:outline-none dark:border-white/[0.08] dark:bg-[#1D2129]"
                value={note}
                maxLength={200}
                placeholder="备注（可选，最多 200 字）"
                aria-label="标记备注"
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="w-[34px] shrink-0 text-[10.5px] font-semibold tracking-[0.02em] text-faint">
                  颜色
                </span>
                <div className="inline-flex flex-wrap items-center gap-[7px]" role="radiogroup" aria-label="标记颜色">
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
                  className="h-7 min-w-0 flex-1 rounded-lg border border-black/[0.06] bg-white px-2 text-xs text-ink transition-colors placeholder:text-faint focus:border-[#4772FA] focus:outline-none dark:border-white/[0.08] dark:bg-[#1D2129]"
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
                  {editingId ? '保存修改' : '保存标记'}
                </button>
              </div>
            </form>
          )}

          {marks.length === 0 ? (
            <p className="m-0 rounded-xl bg-[#F6F7F9] px-3 py-3 text-center text-[11.5px] leading-[1.6] text-faint dark:bg-white/[0.04]">
              这一天还没有标记，点「添加」随手记下一件小事吧。
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-[5px] p-0">
              {marks.map((mark) => (
                <li
                  key={mark.id}
                  className="group flex items-start gap-2 rounded-xl bg-[#F6F7F9] px-3 py-2 transition-colors hover:bg-[#EFF1F4] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]"
                >
                  <span className="mt-px inline-flex size-[18px] shrink-0 items-center justify-center">
                    {mark.emoji ? (
                      <span className="text-sm leading-none">{mark.emoji}</span>
                    ) : (
                      <i
                        className="inline-block size-[9px] rounded-full"
                        style={{ backgroundColor: mark.color || 'var(--color-accent)' }}
                      />
                    )}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="text-[12.5px] leading-[1.45] font-medium text-ink [overflow-wrap:anywhere]">
                      {mark.title}
                    </span>
                    {mark.note && (
                      <span className="line-clamp-2 text-[11px] leading-[1.45] text-muted" title={mark.note}>
                        {mark.note}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      className="inline-flex size-[22px] items-center justify-center rounded-md border-none bg-transparent p-0 text-faint transition-colors hover:bg-active hover:text-ink"
                      title="编辑标记"
                      aria-label="编辑标记"
                      onClick={() => openEdit(mark)}
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-[22px] items-center justify-center rounded-md border-none bg-transparent p-0 text-faint transition-colors hover:bg-danger-soft hover:text-danger"
                      title="删除标记"
                      aria-label="删除标记"
                      onClick={() => handleDeleteMark(mark)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-[7px]" aria-label="当日专注记录">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="m-0 text-xs font-semibold tracking-[0.02em] whitespace-nowrap text-ink">
              番茄专注
            </h3>
            <span className="inline-flex h-5 items-center rounded-full bg-[#4772FA]/10 px-2 text-[10.5px] font-medium whitespace-nowrap text-[#4772FA] tabular-nums">
              {records.length} 次 · {totalFocusMin}m
            </span>
            <span className="flex-1" />
            <button
              type="button"
              className={`${MINI_BTN} bg-[#4772FA]/10 text-[#4772FA] hover:bg-[#4772FA]/15`}
              onClick={handleStartPomodoro}
              title="前往番茄钟并开始专注"
            >
              <Timer size={12} />
              开启番茄
            </button>
          </div>
          {records.length === 0 ? (
            <p className="m-0 rounded-xl bg-[#F6F7F9] px-3 py-3 text-center text-[11.5px] leading-[1.6] text-faint dark:bg-white/[0.04]">
              这一天还没有专注记录，去开启一轮番茄吧。
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {records.map((rec) => (
                <li key={rec.id} className="flex items-center gap-2 rounded-xl bg-[#F6F7F9] px-3 py-2 text-[11.5px] dark:bg-white/[0.04]">
                  <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#4772FA] tabular-nums">
                    {formatTimeClock(rec.completedAt)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink">{rec.tag}</span>
                  <span className="shrink-0 text-[11px] whitespace-nowrap text-muted tabular-nums">
                    {rec.durationMin} 分钟
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  )
}
