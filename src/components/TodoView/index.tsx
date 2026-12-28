import { useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import { CalendarArrowUp, Check, Pencil, Plus, Search, SquarePen, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { MARK_COLORS } from '../../services/db'
import { playCheckTick } from '../../services/sound'
import { formatDateKey, getMonthKey, getTodayKey, parseDateKey } from '../../utils/date'
import type { MarkItem } from '../../types/riji'

type TodoFilter = 'today' | 'week' | 'all' | 'done'

interface FlatTodo {
  dateKey: string
  mark: MarkItem
}

interface TodoGroup {
  key: string
  title: string
  subtitle?: string
  overdue?: boolean
  items: FlatTodo[]
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const DEFAULT_COLOR = MARK_COLORS[3].hex

const FILTERS: ReadonlyArray<{ id: TodoFilter; label: string }> = [
  { id: 'today', label: '今日' },
  { id: 'week', label: '最近 7 天' },
  { id: 'all', label: '全部' },
  { id: 'done', label: '已完成' }
]

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKey(dateKey)
  date.setDate(date.getDate() + deltaDays)
  return formatDateKey(date)
}

function formatDayLabel(dateKey: string): string {
  const date = parseDateKey(dateKey)
  return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`
}

function formatShortDay(dateKey: string): string {
  const date = parseDateKey(dateKey)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export default function TodoView() {
  const {
    marksByMonth,
    loadAllMarks,
    addOrUpdateMark,
    removeMark,
    openQuickTodo,
    startPomodoroForTodo,
    settings,
    pushToast,
    postponeOverdueTodos,
    ensureMonthLoaded,
    setSelectedDateKey,
    setViewYearMonth,
    setActiveTab
  } = useApp()

  const todayKey = getTodayKey()
  const tomorrowKey = shiftDateKey(todayKey, 1)
  const weekEndKey = shiftDateKey(todayKey, 6)

  const [filter, setFilter] = useState<TodoFilter>('today')
  const [query, setQuery] = useState('')
  const [quickTitle, setQuickTitle] = useState('')
  const [quickTarget, setQuickTarget] = useState<'today' | 'tomorrow'>('today')
  const [poppedId, setPoppedId] = useState<string | null>(null)

  // 挂载时拉取全部月份的待办
  useEffect(() => {
    loadAllMarks()
  }, [loadAllMarks])

  useEffect(() => {
    if (!poppedId) return
    const timer = window.setTimeout(() => setPoppedId(null), 340)
    return () => window.clearTimeout(timer)
  }, [poppedId])

  const allTodos = useMemo<FlatTodo[]>(() => {
    const list: FlatTodo[] = []
    for (const byDay of Object.values(marksByMonth)) {
      if (!byDay || typeof byDay !== 'object') continue
      for (const [dateKey, marks] of Object.entries(byDay)) {
        if (!Array.isArray(marks)) continue
        for (const mark of marks) {
          if (mark && mark.id) list.push({ dateKey, mark })
        }
      }
    }
    const seen = new Set<string>()
    return list.filter(({ dateKey, mark }) => {
      const uniqueKey = `${dateKey}:${mark.id}`
      if (seen.has(uniqueKey)) return false
      seen.add(uniqueKey)
      return true
    })
  }, [marksByMonth])

  const counts = useMemo(() => {
    let today = 0
    let week = 0
    let all = 0
    let done = 0
    for (const { dateKey, mark } of allTodos) {
      if (mark.done === true) {
        done++
        continue
      }
      all++
      if (dateKey <= todayKey) today++
      if (dateKey >= todayKey && dateKey <= weekEndKey) week++
    }
    return { today, week, all, done }
  }, [allTodos, todayKey, weekEndKey])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return allTodos
      .filter(({ dateKey, mark }) => {
        const isDone = mark.done === true
        if (filter === 'today') {
          if (dateKey < todayKey) return !isDone
          if (dateKey === todayKey) return true
          return false
        }
        if (filter === 'week') return dateKey >= todayKey && dateKey <= weekEndKey
        if (filter === 'done') return isDone
        return true
      })
      .filter(({ mark }) => {
        if (!keyword) return true
        return `${mark.title || ''} ${mark.note || ''}`.toLowerCase().includes(keyword)
      })
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? -1 : 1
        const doneDiff = Number(a.mark.done === true) - Number(b.mark.done === true)
        if (doneDiff !== 0) return doneDiff
        return (a.mark.createdAt || 0) - (b.mark.createdAt || 0)
      })
  }, [allTodos, filter, query, todayKey, weekEndKey])

  const groups = useMemo<TodoGroup[]>(() => {
    const overdue: FlatTodo[] = []
    const today: FlatTodo[] = []
    const tomorrow: FlatTodo[] = []
    const upcomingByDate = new Map<string, FlatTodo[]>()
    const completed: FlatTodo[] = []

    for (const item of filtered) {
      if (item.mark.done === true) {
        completed.push(item)
        continue
      }
      if (item.dateKey < todayKey) overdue.push(item)
      else if (item.dateKey === todayKey) today.push(item)
      else if (item.dateKey === tomorrowKey) tomorrow.push(item)
      else {
        const bucket = upcomingByDate.get(item.dateKey) ?? []
        bucket.push(item)
        upcomingByDate.set(item.dateKey, bucket)
      }
    }

    const result: TodoGroup[] = []
    if (overdue.length > 0) {
      result.push({
        key: 'overdue',
        title: '已逾期',
        subtitle: `自 ${formatShortDay(overdue[0].dateKey)} 起`,
        overdue: true,
        items: overdue
      })
    }
    if (today.length > 0) {
      result.push({
        key: 'today',
        title: '今天',
        subtitle: formatDayLabel(todayKey),
        items: today
      })
    }
    if (tomorrow.length > 0) {
      result.push({
        key: 'tomorrow',
        title: '明天',
        subtitle: formatDayLabel(tomorrowKey),
        items: tomorrow
      })
    }
    for (const dateKey of Array.from(upcomingByDate.keys()).sort()) {
      result.push({
        key: `upcoming-${dateKey}`,
        title: formatDayLabel(dateKey),
        items: upcomingByDate.get(dateKey) || []
      })
    }
    if (completed.length > 0) {
      result.push({
        key: 'completed',
        title: '已完成',
        items: completed
      })
    }
    return result
  }, [filtered, todayKey, tomorrowKey])

  const soundEnabled = settings.pomodoro.soundEnabled !== false

  const handleToggleDone = (item: FlatTodo) => {
    addOrUpdateMark(item.dateKey, { ...item.mark, done: item.mark.done !== true })
    setPoppedId(item.mark.id)
    if (soundEnabled) playCheckTick()
  }

  const handleDelete = (item: FlatTodo) => {
    removeMark(item.dateKey, item.mark.id)
    pushToast('已删除待办', 'info')
  }

  const handleGoToDate = (dateKey: string) => {
    const [year, month] = dateKey.split('-').map(Number)
    ensureMonthLoaded(getMonthKey(dateKey))
    setSelectedDateKey(dateKey)
    setViewYearMonth(year, month)
    setActiveTab('calendar')
  }

  const handleQuickAdd = () => {
    const cleanTitle = quickTitle.trim()
    if (!cleanTitle) {
      pushToast('请先填写待办内容', 'warning')
      return
    }
    const targetDate = quickTarget === 'tomorrow' ? tomorrowKey : todayKey
    addOrUpdateMark(targetDate, {
      title: cleanTitle,
      color: DEFAULT_COLOR,
      done: false
    })
    pushToast(quickTarget === 'tomorrow' ? '已添加到明天' : '已添加到今天', 'success')
    setQuickTitle('')
  }

  const handleQuickKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleQuickAdd()
    }
  }

  const handleBlankDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.closest('[data-todo-card], button, input, textarea, a, [data-no-blank-dblclick]')) return
    openQuickTodo(todayKey)
  }

  const renderTodoCard = (item: FlatTodo) => {
    const { dateKey, mark } = item
    const isDone = mark.done === true
    const markColor = mark.color || DEFAULT_COLOR
    return (
      <div
        key={`${dateKey}-${mark.id}`}
        data-todo-card
        className={`group animate-card-in flex items-center gap-2.5 rounded-xl border border-black/[0.05] bg-white px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:border-black/[0.09] hover:shadow-[0_3px_12px_rgba(15,23,42,0.06)] dark:border-white/[0.06] dark:bg-white/[0.045] dark:hover:border-white/[0.12] dark:hover:shadow-none ${
          isDone ? 'opacity-70' : ''
        }`}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button, input, a')) return
          openQuickTodo(dateKey, mark)
        }}
      >
        <button
          type="button"
          className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2 bg-transparent p-0 transition-colors ${
            poppedId === mark.id ? 'animate-check-pop' : ''
          }`}
          style={{
            borderColor: markColor,
            backgroundColor: isDone ? markColor : 'transparent'
          }}
          aria-label={isDone ? `标记「${mark.title}」为未完成` : `完成「${mark.title}」`}
          aria-pressed={isDone}
          onClick={(e) => {
            e.stopPropagation()
            handleToggleDone(item)
          }}
        >
          {isDone && <Check size={12} strokeWidth={3} className="text-white" />}
        </button>

        {mark.emoji && (
          <span className="shrink-0 text-[15px] leading-none" aria-hidden="true">
            {mark.emoji}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div
            className={`truncate text-[13px] font-medium ${
              isDone ? 'text-faint line-through' : 'text-ink'
            }`}
          >
            {mark.title}
          </div>
          {mark.note && <div className="truncate text-[11.5px] text-muted">{mark.note}</div>}
        </div>

        <button
          type="button"
          className="inline-flex h-6 shrink-0 items-center rounded-full border-none bg-black/[0.035] px-2 text-[10.5px] font-medium whitespace-nowrap text-muted tabular-nums transition-colors hover:bg-accent-soft hover:text-accent dark:bg-white/[0.06]"
          title="跳转到万年历该日"
          onClick={(e) => {
            e.stopPropagation()
            handleGoToDate(dateKey)
          }}
        >
          {formatShortDay(dateKey)}
        </button>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            className="inline-flex h-7 items-center gap-1 rounded-lg border-none bg-transparent px-1.5 text-[11px] font-medium whitespace-nowrap text-muted transition-colors hover:bg-pomo-soft hover:text-pomo"
            title="立即专注"
            aria-label={`为「${mark.title}」开启番茄专注`}
            onClick={(e) => {
              e.stopPropagation()
              startPomodoroForTodo(mark.title)
            }}
          >
            🍅 专注
          </button>
          <button
            type="button"
            className="inline-flex size-7 items-center justify-center rounded-lg border-none bg-transparent p-0 text-muted transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.08]"
            title="编辑待办"
            aria-label={`编辑「${mark.title}」`}
            onClick={(e) => {
              e.stopPropagation()
              openQuickTodo(dateKey, mark)
            }}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="inline-flex size-7 items-center justify-center rounded-lg border-none bg-transparent p-0 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
            title="删除待办"
            aria-label={`删除「${mark.title}」`}
            onClick={(e) => {
              e.stopPropagation()
              handleDelete(item)
            }}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    )
  }

  const emptyTitle = query.trim()
    ? '没有匹配的待办'
    : filter === 'done'
      ? '还没有已完成的待办'
      : filter === 'today'
        ? '今天还没有待办'
        : '暂无可展示的待办'

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#FAFAFB] dark:bg-[#13161B]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-7">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="m-0 shrink-0 text-[17px] font-semibold tracking-[0.01em] whitespace-nowrap text-ink">
            待办
          </h1>
          <div
            className="inline-flex items-center gap-1 rounded-full bg-black/[0.035] p-0.5 dark:bg-white/[0.05]"
            role="tablist"
            aria-label="待办筛选"
          >
            {FILTERS.map((f) => {
              const active = filter === f.id
              const count = counts[f.id]
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`inline-flex h-7 items-center gap-1 rounded-full border-none px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-all duration-150 active:scale-95 ${
                    active
                      ? 'bg-accent text-white shadow-sm'
                      : 'bg-transparent text-muted hover:text-ink'
                  }`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  {count > 0 && (
                    <span
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-black/[0.06] text-muted dark:bg-white/[0.1]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="relative">
            <Search
              size={13}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索待办…"
              aria-label="搜索待办"
              className="h-8 w-[144px] rounded-full border border-black/[0.06] bg-white pr-2.5 pl-7 text-[12px] text-ink transition-colors placeholder:text-faint focus:border-accent focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.05]"
            />
          </div>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border-none bg-accent p-0 text-white shadow-sm transition-all duration-150 hover:bg-accent-hover active:scale-92"
            title="新建待办"
            aria-label="新建待办"
            onClick={() => openQuickTodo(todayKey)}
          >
            <Plus size={18} strokeWidth={2.2} />
          </button>
        </div>
      </header>

      <div className="shrink-0 px-7 pb-3">
        <div className="flex items-center gap-2 rounded-2xl border border-black/[0.05] bg-white px-4 py-2 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-white/[0.045] dark:shadow-none">
          <Plus size={16} className="shrink-0 text-accent" aria-hidden="true" />
          <input
            type="text"
            value={quickTitle}
            maxLength={60}
            onChange={(e) => setQuickTitle(e.target.value)}
            onKeyDown={handleQuickKeyDown}
            placeholder={
              quickTarget === 'tomorrow'
                ? '添加明天待办，按 Enter 保存…'
                : '添加今日待办，按 Enter 保存…'
            }
            aria-label={quickTarget === 'tomorrow' ? '添加明天待办' : '添加今日待办'}
            className="h-7 min-w-0 flex-1 border-none bg-transparent text-[13px] text-ink placeholder:text-faint focus:outline-none"
          />
          <button
            type="button"
            className={`inline-flex h-7 shrink-0 items-center rounded-full border-none px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
              quickTarget === 'tomorrow'
                ? 'bg-accent-soft text-accent'
                : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/[0.07]'
            }`}
            title="切换快速添加日期（今天 / 明天）"
            aria-label={`当前添加到${quickTarget === 'tomorrow' ? '明天' : '今天'}，点击切换`}
            onClick={() => setQuickTarget((prev) => (prev === 'today' ? 'tomorrow' : 'today'))}
          >
            {quickTarget === 'tomorrow' ? '明天' : '今天'}
          </button>
          <button
            type="button"
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-transparent px-2.5 text-[11.5px] font-medium whitespace-nowrap text-muted transition-colors hover:border-accent hover:text-accent dark:border-white/[0.09]"
            title="打开完整待办卡片"
            onClick={() => openQuickTodo(quickTarget === 'tomorrow' ? tomorrowKey : todayKey)}
          >
            <SquarePen size={12} aria-hidden="true" />
            详情
          </button>
        </div>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-7 pb-7"
        onDoubleClick={handleBlankDoubleClick}
      >
        {groups.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-2.5 text-center select-none">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <Check size={26} strokeWidth={2} aria-hidden="true" />
            </div>
            <p className="m-0 text-[13.5px] font-medium text-ink">{emptyTitle}</p>
            <p className="m-0 text-[12px] text-muted">
              在上方输入框按 Enter 快速添加，或双击空白处弹出待办卡片
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <section key={group.key} aria-label={group.title}>
                <div
                  data-no-blank-dblclick
                  className="mb-1.5 flex items-center gap-2 px-1"
                >
                  {group.overdue ? (
                    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-danger-soft px-2 text-[11px] font-semibold whitespace-nowrap text-danger">
                      <span className="size-1.5 rounded-full bg-danger" aria-hidden="true" />
                      {group.title}
                    </span>
                  ) : (
                    <h2 className="m-0 shrink-0 text-[12.5px] font-semibold tracking-[0.01em] whitespace-nowrap text-ink">
                      {group.title}
                    </h2>
                  )}
                  {group.subtitle && (
                    <span className="shrink-0 text-[11.5px] whitespace-nowrap text-muted tabular-nums">
                      {group.subtitle}
                    </span>
                  )}
                  <span className="shrink-0 text-[11px] whitespace-nowrap text-faint tabular-nums">
                    {group.items.length} 项
                  </span>
                  <span
                    className="h-px min-w-4 flex-1 bg-black/[0.05] dark:bg-white/[0.06]"
                    aria-hidden="true"
                  />
                  {group.overdue && group.items.length > 0 && (
                    <button
                      type="button"
                      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border-none bg-accent-soft px-2.5 text-[11px] font-medium whitespace-nowrap text-accent outline-none transition-colors hover:bg-accent hover:text-white focus-visible:ring-2 focus-visible:ring-accent/40"
                      title="把全部逾期待办顺延到今天"
                      onClick={() => {
                        const count = postponeOverdueTodos()
                        pushToast(`已将 ${count} 条逾期待办顺延到今天`, 'success')
                      }}
                    >
                      <CalendarArrowUp size={12} aria-hidden="true" />
                      全部顺延到今天
                    </button>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  {group.items.map((item) => renderTodoCard(item))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
