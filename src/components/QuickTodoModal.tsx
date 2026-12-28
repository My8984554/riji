import { useEffect, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Trash2, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { MARK_COLORS, QUICK_EMOJIS } from '../services/db'
import { formatDateKey, getTodayKey, parseDateKey } from '../utils/date'
import type { MarkDraft } from '../types/riji'

const DEFAULT_COLOR = MARK_COLORS[3].hex

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKey(dateKey)
  date.setDate(date.getDate() + deltaDays)
  return formatDateKey(date)
}

export default function QuickTodoModal() {
  const {
    quickTodoState,
    closeQuickTodo,
    addOrUpdateMark,
    removeMark,
    startPomodoroForTodo,
    pushToast
  } = useApp()
  const { open, editingMark } = quickTodoState
  const isEditing = Boolean(editingMark)

  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [dateKey, setDateKey] = useState(getTodayKey())
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [emoji, setEmoji] = useState('')

  // 打开弹窗时按新建 / 编辑态回填表单
  useEffect(() => {
    if (!open) return
    setTitle(editingMark?.title || '')
    setNote(editingMark?.note || '')
    setDateKey(quickTodoState.dateKey || getTodayKey())
    setColor(editingMark?.color || DEFAULT_COLOR)
    setEmoji(editingMark?.emoji || '')
  }, [open, editingMark, quickTodoState.dateKey])

  // Esc 关闭
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeQuickTodo()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, closeQuickTodo])

  if (!open) return null

  const todayKey = getTodayKey()
  const quickDates: ReadonlyArray<{ label: string; key: string }> = [
    { label: '今天', key: todayKey },
    { label: '明天', key: shiftDateKey(todayKey, 1) },
    { label: '后天', key: shiftDateKey(todayKey, 2) }
  ]
  const originalDateKey = quickTodoState.dateKey || todayKey
  const activeDateKey = dateKey || originalDateKey

  const handleSave = () => {
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      pushToast('请先填写待办标题', 'warning')
      return
    }
    const draft: MarkDraft = {
      ...(editingMark ? { id: editingMark.id, createdAt: editingMark.createdAt } : {}),
      title: cleanTitle,
      note: note.trim() || undefined,
      color,
      emoji: emoji.trim() || undefined,
      done: editingMark?.done === true
    }
    if (editingMark && activeDateKey !== originalDateKey) {
      // 改期：先移除旧日期下的记录，再写入新日期，保持 id 连续
      removeMark(originalDateKey, editingMark.id)
    }
    addOrUpdateMark(activeDateKey, draft)
    pushToast(isEditing ? '已更新待办' : '已添加待办', 'success')
    closeQuickTodo()
  }

  const handleTitleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleSave()
    }
  }

  const handleDelete = () => {
    if (!editingMark) return
    removeMark(originalDateKey, editingMark.id)
    pushToast('已删除待办', 'info')
    closeQuickTodo()
  }

  const handleFocusNow = () => {
    if (!editingMark) return
    const cleanTitle = title.trim() || editingMark.title
    closeQuickTodo()
    startPomodoroForTodo(cleanTitle)
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex animate-fade-in items-center justify-center bg-black/35 p-4 backdrop-blur-[3px]"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeQuickTodo()
      }}
    >
      <div
        className="animate-modal-in max-h-[90vh] w-[420px] max-w-[92vw] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#1D2129] dark:ring-1 dark:ring-white/[0.08]"
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? '编辑待办' : '添加待办'}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="m-0 text-[15px] font-semibold tracking-[0.01em] text-ink">
            {isEditing ? '编辑待办' : '添加待办'}
          </h2>
          <button
            type="button"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-none bg-black/[0.045] p-0 text-muted outline-none transition-colors hover:bg-black/[0.1] hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 dark:bg-white/[0.07] dark:hover:bg-white/[0.14]"
            title="关闭 (Esc)"
            aria-label="关闭弹窗"
            onClick={closeQuickTodo}
          >
            <X size={16} />
          </button>
        </div>

        <input
          type="text"
          autoFocus
          maxLength={60}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={handleTitleKeyDown}
          placeholder="要做什么？"
          aria-label="待办标题"
          className="mb-2.5 w-full rounded-xl border border-black/[0.06] bg-[#F6F7F9] px-3.5 py-2.5 text-[15px] font-semibold text-ink transition-colors placeholder:font-normal placeholder:text-faint focus:border-accent focus:bg-white focus:outline-none dark:border-white/[0.07] dark:bg-white/[0.05] dark:focus:bg-white/[0.07]"
        />

        <textarea
          rows={2}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="添加备注（可选）"
          aria-label="待办备注"
          className="mb-3 w-full resize-none rounded-xl border border-black/[0.06] bg-[#F6F7F9] px-3.5 py-2 text-[12.5px] text-ink transition-colors placeholder:text-faint focus:border-accent focus:bg-white focus:outline-none dark:border-white/[0.07] dark:bg-white/[0.05] dark:focus:bg-white/[0.07]"
        />

        <div className="mb-3 flex items-center gap-2">
          <span className="w-9 shrink-0 text-[11.5px] font-medium text-muted">日期</span>
          <div className="flex shrink-0 items-center gap-1">
            {quickDates.map((d) => {
              const active = activeDateKey === d.key
              return (
                <button
                  key={d.key}
                  type="button"
                  className={`inline-flex h-6 items-center rounded-full px-2 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-accent text-white shadow-sm'
                      : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/[0.07]'
                  }`}
                  onClick={() => setDateKey(d.key)}
                >
                  {d.label}
                </button>
              )
            })}
          </div>
          <input
            type="date"
            min="1901-01-01"
            max="2099-12-31"
            value={activeDateKey}
            onChange={(e) => setDateKey(e.target.value || originalDateKey)}
            aria-label="选择日期"
            className="h-7 min-w-0 flex-1 rounded-lg border border-black/[0.07] bg-[#F6F7F9] px-2 text-[11.5px] text-ink tabular-nums transition-colors focus:border-accent focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.05] dark:focus:bg-white/[0.07]"
          />
        </div>

        <div className="mb-3 flex items-center gap-2">
          <span className="w-9 shrink-0 text-[11.5px] font-medium text-muted">颜色</span>
          <div className="flex items-center gap-2">
            {MARK_COLORS.map((c) => {
              const active = color === c.hex
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`size-5 shrink-0 rounded-full transition-all duration-150 active:scale-90 ${
                    active ? 'ring-2 ring-accent ring-offset-2 ring-offset-white dark:ring-offset-[#1D2129]' : ''
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                  aria-label={c.label}
                  aria-pressed={active}
                  onClick={() => setColor(c.hex)}
                />
              )
            })}
          </div>
        </div>

        <div className="mb-3 flex items-center gap-2">
          <span className="w-9 shrink-0 text-[11.5px] font-medium text-muted">图标</span>
          <div className="flex min-w-0 items-center gap-1">
            {QUICK_EMOJIS.map((item) => {
              const active = emoji === item
              return (
                <button
                  key={item}
                  type="button"
                  className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[13px] leading-none transition-colors ${
                    active
                      ? 'bg-accent-soft ring-1 ring-accent'
                      : 'bg-black/[0.035] hover:bg-black/[0.07] dark:bg-white/[0.06] dark:hover:bg-white/[0.1]'
                  }`}
                  aria-label={`选择图标 ${item}`}
                  aria-pressed={active}
                  onClick={() => setEmoji(active ? '' : item)}
                >
                  {item}
                </button>
              )
            })}
            <input
              type="text"
              maxLength={8}
              value={QUICK_EMOJIS.includes(emoji) ? '' : emoji}
              onChange={(e) => setEmoji(e.target.value)}
              placeholder="自定义"
              aria-label="自定义图标"
              className="h-6 w-14 min-w-0 shrink-0 rounded-full border border-black/[0.06] bg-transparent px-2 text-center text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none dark:border-white/[0.08]"
            />
          </div>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-3.5 dark:border-white/[0.07]">
          <div className="flex min-w-0 items-center gap-1">
            {isEditing ? (
              <>
                <button
                  type="button"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border-none bg-pomo-soft px-2.5 text-[12px] font-medium whitespace-nowrap text-pomo transition-colors hover:brightness-95"
                  onClick={handleFocusNow}
                >
                  🍅 立即专注
                </button>
                <button
                  type="button"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border-none bg-transparent px-2.5 text-[12px] font-medium whitespace-nowrap text-danger transition-colors hover:bg-danger-soft"
                  onClick={handleDelete}
                >
                  <Trash2 size={13} />
                  删除
                </button>
              </>
            ) : (
              <span className="text-[11px] text-faint">按 Enter 快速保存</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-lg border-none bg-[#F1F3F6] px-3.5 text-[12px] font-medium text-ink transition-colors hover:bg-[#E7EAF0] dark:bg-white/[0.07] dark:hover:bg-white/[0.11]"
              onClick={closeQuickTodo}
            >
              取消
            </button>
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-lg border-none bg-accent px-4 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-accent-hover"
              onClick={handleSave}
            >
              保存待办
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
