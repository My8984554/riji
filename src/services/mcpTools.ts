import * as db from './db'
import { resolveLunarToSolarDateKey } from './calendarEngine'
import {
  computeCountdownMeta,
  createId,
  formatDateKey,
  getTodayKey,
  parseDateKey
} from '../utils/date'
import type { CountdownDay, CountdownRepeat, MarkItem } from '../types/riji'

export const RIJI_MCP_TOOL_LIST: Array<{ name: string; label: string; desc: string }> = [
  { name: 'add_todo', label: '新增待办', desc: '在指定日期（默认今天）添加一条待办' },
  { name: 'list_todos', label: '查询待办', desc: '按日期、日期区间、完成状态或关键词筛选待办' },
  { name: 'complete_todo', label: '更新待办状态', desc: '按 id 或标题标记待办完成 / 取消完成' },
  { name: 'delete_todo', label: '删除待办', desc: '按 id 与可选日期删除待办' },
  { name: 'add_countdown', label: '新增倒数日', desc: '创建倒数日 / 纪念日，支持每年农历循环' }
]

const DEFAULT_MARK_COLOR = '#4772FA'
const REPEAT_TYPES: CountdownRepeat[] = ['none', 'monthly', 'yearly-solar', 'yearly-lunar']

let registered = false
let onMutate: (() => void) | null = null

export function setMcpRefreshListener(fn: (() => void) | null): void {
  onMutate = fn
}

export function isRijiMcpAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.utools) &&
    typeof window.utools.registerTool === 'function'
  )
}

function shiftToday(offsetDays: number): string {
  const base = parseDateKey(getTodayKey())
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays, 12, 0, 0, 0)
  return formatDateKey(d)
}

export function resolveInputDate(raw?: unknown): string {
  if (raw === undefined || raw === null) return getTodayKey()
  if (typeof raw !== 'string') {
    throw new Error('日期参数必须是字符串，例如 YYYY-MM-DD、今天、明天、后天、大后天')
  }
  const text = raw.trim()
  if (!text) return getTodayKey()

  const relativeOffsets: Record<string, number> = {
    今天: 0,
    明天: 1,
    后天: 2,
    大后天: 3
  }
  if (Object.prototype.hasOwnProperty.call(relativeOffsets, text)) {
    return shiftToday(relativeOffsets[text])
  }

  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text)
  if (!match) {
    throw new Error(`无法识别的日期格式「${text}」，请使用 YYYY-MM-DD 或 今天 / 明天 / 后天 / 大后天`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error(`日期「${text}」不合法：月份需为 1–12，日期需为 1–31`)
  }
  const candidate = new Date(year, month - 1, day, 12, 0, 0, 0)
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    throw new Error(`日期「${text}」不存在，请检查月份与天数`)
  }
  return formatDateKey(candidate)
}

function resolveColor(raw?: unknown): string {
  if (raw === undefined || raw === null) return DEFAULT_MARK_COLOR
  if (typeof raw !== 'string') {
    throw new Error('color 必须是颜色 id（coral/amber/emerald/sky/violet/rose）或 #RRGGBB')
  }
  const text = raw.trim()
  if (!text) return DEFAULT_MARK_COLOR
  const named = db.MARK_COLORS.find((c) => c.id === text.toLowerCase())
  if (named) return named.hex
  if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toUpperCase()
  throw new Error(
    `不支持的颜色「${text}」，请使用 coral / amber / emerald / sky / violet / rose 或 #RRGGBB`
  )
}

function requireTitle(raw: unknown, label: string, maxLen: number): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error(`${label}不能为空，请提供非空字符串`)
  }
  const title = raw.trim()
  if (title.length > maxLen) {
    throw new Error(`${label}过长（${title.length} 字），请控制在 ${maxLen} 字以内`)
  }
  return title
}

function optionalText(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string') throw new Error(`${field} 必须是字符串`)
  const text = raw.trim()
  return text ? text : undefined
}

function optionalDateKey(raw: unknown, field: string): string | null {
  if (raw === undefined || raw === null) return null
  if (typeof raw === 'string' && !raw.trim()) return null
  try {
    return resolveInputDate(raw)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`${field} 参数无效：${message}`)
  }
}

function resolveStatus(raw: unknown): 'all' | 'pending' | 'done' {
  if (raw === undefined || raw === null || raw === '') return 'pending'
  if (raw === 'all' || raw === 'pending' || raw === 'done') return raw
  throw new Error(`status 只支持 all、pending 或 done，收到「${String(raw)}」`)
}

function resolveRepeatType(raw: unknown): CountdownRepeat {
  if (raw === undefined || raw === null || raw === '') return 'none'
  if (typeof raw === 'string' && (REPEAT_TYPES as string[]).includes(raw)) {
    return raw as CountdownRepeat
  }
  throw new Error(
    `repeatType 只支持 none、monthly、yearly-solar 或 yearly-lunar，收到「${String(raw)}」`
  )
}

function resolveIntInRange(raw: unknown, field: string, min: number, max: number): number {
  if (raw === undefined || raw === null || raw === '') {
    throw new Error(`${field} 为必填整数（${min}–${max}）`)
  }
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${field} 必须是 ${min}–${max} 之间的整数，收到「${String(raw)}」`)
  }
  return n
}

function resolveOptionalBoolean(raw: unknown, field: string, fallback: boolean): boolean {
  if (raw === undefined || raw === null) return fallback
  if (typeof raw !== 'boolean') throw new Error(`${field} 必须是布尔值（true 或 false）`)
  return raw
}

interface LocatedMark {
  date: string
  mark: MarkItem
}

type MarksByMonth = ReturnType<typeof db.getAllMarksMap>

function collectMarks(allMap: MarksByMonth): Array<{ date: string; marks: MarkItem[] }> {
  const byDate = new Map<string, MarkItem[]>()
  for (const marksByDay of Object.values(allMap)) {
    for (const [date, marks] of Object.entries(marksByDay)) {
      if (!Array.isArray(marks)) continue
      byDate.set(date, marks)
    }
  }
  return Array.from(byDate.entries())
    .map(([date, marks]) => ({ date, marks }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

function findMarkById(id: string, preferredDate?: string | null): LocatedMark | null {
  const allMap = db.getAllMarksMap()
  const days = collectMarks(allMap)
  if (preferredDate) {
    const day = days.find((d) => d.date === preferredDate)
    const hit = (day?.marks || []).find((m) => m?.id === id)
    if (hit) return { date: preferredDate, mark: hit }
  }
  for (const day of days) {
    const hit = day.marks.find((m) => m?.id === id)
    if (hit) return { date: day.date, mark: hit }
  }
  return null
}

function findMarkByTitle(titleQuery: string, dateKey: string | null): LocatedMark {
  const allMap = db.getAllMarksMap()
  const query = titleQuery.trim()
  const lower = query.toLowerCase()
  const pool: LocatedMark[] = []
  for (const day of collectMarks(allMap)) {
    if (dateKey && day.date !== dateKey) continue
    for (const mark of day.marks) {
      if (mark && typeof mark.title === 'string') pool.push({ date: day.date, mark })
    }
  }
  const exact = pool.filter((x) => x.mark.title.trim() === query)
  const matches =
    exact.length > 0
      ? exact
      : pool.filter((x) => x.mark.title.toLowerCase().includes(lower))
  if (matches.length === 0) {
    throw new Error(
      `未找到标题匹配「${query}」的待办${dateKey ? `（日期 ${dateKey}）` : ''}，请确认标题，或先用 list_todos 查询`
    )
  }
  if (matches.length > 1) {
    const preview = matches
      .slice(0, 5)
      .map((x) => `${x.date} / ${x.mark.id} / ${x.mark.title}`)
      .join('；')
    const suffix = matches.length > 5 ? ' 等' : ''
    throw new Error(
      `匹配到多条待办（共 ${matches.length} 条），请提供 id 或 date 精确指定：${preview}${suffix}`
    )
  }
  return matches[0]
}

interface TodoListItem {
  id: string
  date: string
  title: string
  done: boolean
  note?: string
  emoji?: string
  color?: string
}

function handleAddTodo(raw: Record<string, unknown>) {
  const title = requireTitle(raw.title, '待办标题', 60)
  const dateKey = resolveInputDate(raw.date)
  const note = optionalText(raw.note, 'note')
  const emoji = optionalText(raw.emoji, 'emoji')
  const color = resolveColor(raw.color)
  const id = createId('mrk')
  db.upsertMark(dateKey, { id, title, note, emoji, color, done: false })
  onMutate?.()
  return { ok: true, id, date: dateKey, title, done: false }
}

function handleListTodos(raw: Record<string, unknown>) {
  const dateKey = optionalDateKey(raw.date, 'date')
  const startKey = optionalDateKey(raw.startDate, 'startDate')
  const endKey = optionalDateKey(raw.endDate, 'endDate')
  if (startKey && endKey && startKey > endKey) {
    throw new Error(`startDate（${startKey}）不能晚于 endDate（${endKey}）`)
  }
  if (dateKey && (startKey || endKey)) {
    throw new Error('date 不能与 startDate / endDate 同时使用，请二选一')
  }
  const status = resolveStatus(raw.status)
  const keyword = optionalText(raw.keyword, 'keyword')
  const keywordLower = keyword ? keyword.toLowerCase() : ''
  const hasExplicitFilter =
    dateKey !== null ||
    startKey !== null ||
    endKey !== null ||
    keywordLower.length > 0 ||
    (raw.status !== undefined && raw.status !== null && raw.status !== '')

  const todayKey = getTodayKey()
  const futureLimit = shiftToday(7)
  const allMap = db.getAllMarksMap()
  const rows: Array<{ item: TodoListItem; createdAt: number }> = []

  for (const day of collectMarks(allMap)) {
    const date = day.date
    for (const mark of day.marks) {
      if (!mark || typeof mark.id !== 'string') continue
      if (dateKey && date !== dateKey) continue
      if (startKey && date < startKey) continue
      if (endKey && date > endKey) continue
      if (status === 'pending' && mark.done) continue
      if (status === 'done' && !mark.done) continue
      if (keywordLower) {
        const haystack = `${mark.title || ''}\n${mark.note || ''}`.toLowerCase()
        if (!haystack.includes(keywordLower)) continue
      }
      if (!hasExplicitFilter) {
        const inDefaultWindow = date >= todayKey && date <= futureLimit
        const overduePending = date < todayKey && !mark.done
        if (!inDefaultWindow && !overduePending) continue
      }
      const item: TodoListItem = {
        id: mark.id,
        date,
        title: mark.title || '',
        done: Boolean(mark.done)
      }
      if (mark.note) item.note = mark.note
      if (mark.emoji) item.emoji = mark.emoji
      if (mark.color) item.color = mark.color
      rows.push({ item, createdAt: mark.createdAt || 0 })
    }
  }

  rows.sort((a, b) => {
    if (a.item.date !== b.item.date) return a.item.date.localeCompare(b.item.date)
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt
    return a.item.title.localeCompare(b.item.title, 'zh-Hans-CN')
  })
  const items = rows.map((r) => r.item)
  return { count: items.length, items }
}

function handleCompleteTodo(raw: Record<string, unknown>) {
  const id = optionalText(raw.id, 'id')
  const titleQuery = optionalText(raw.title, 'title')
  const dateKey = optionalDateKey(raw.date, 'date')
  const nextDone = resolveOptionalBoolean(raw.done, 'done', true)
  if (!id && !titleQuery) {
    throw new Error('请提供待办 id 或 title，以指定要更新完成状态的待办')
  }

  let located: LocatedMark | null = null
  if (id) {
    located = findMarkById(id, dateKey)
    if (!located) {
      throw new Error(
        `未找到 id 为「${id}」的待办${dateKey ? `（日期 ${dateKey}）` : ''}，请确认 id 是否正确，或先用 list_todos 查询`
      )
    }
  } else if (titleQuery) {
    located = findMarkByTitle(titleQuery, dateKey)
  }
  if (!located) throw new Error('未找到要更新的待办')

  db.upsertMark(located.date, { ...located.mark, id: located.mark.id, done: nextDone })
  onMutate?.()
  return {
    ok: true,
    id: located.mark.id,
    date: located.date,
    title: located.mark.title,
    done: nextDone
  }
}

function handleDeleteTodo(raw: Record<string, unknown>) {
  const id = optionalText(raw.id, 'id')
  if (!id) {
    throw new Error('id 不能为空，请提供要删除的待办 id（可先用 list_todos 查询）')
  }
  const dateKey = optionalDateKey(raw.date, 'date')
  const located = findMarkById(id, dateKey)
  if (!located) {
    throw new Error(
      `未找到 id 为「${id}」的待办${dateKey ? `（日期 ${dateKey}）` : ''}，请确认 id 是否正确`
    )
  }
  db.deleteMark(located.date, located.mark.id)
  onMutate?.()
  return { ok: true, id: located.mark.id, date: located.date }
}

function handleAddCountdown(raw: Record<string, unknown>) {
  const title = requireTitle(raw.title, '倒数日标题', 60)
  const repeatType = resolveRepeatType(raw.repeatType)
  const emoji = optionalText(raw.emoji, 'emoji')
  const pinned = resolveOptionalBoolean(raw.pinned, 'pinned', false)

  let lunarMonth: number | undefined
  let lunarDay: number | undefined
  let targetDate: string

  if (repeatType === 'yearly-lunar') {
    lunarMonth = resolveIntInRange(raw.lunarMonth, 'lunarMonth', 1, 12)
    lunarDay = resolveIntInRange(raw.lunarDay, 'lunarDay', 1, 30)
    const rawTarget =
      raw.targetDate === undefined || raw.targetDate === null || raw.targetDate === ''
        ? null
        : resolveInputDate(raw.targetDate)
    const todayKey = getTodayKey()
    let resolved: string | null = null
    if (rawTarget) {
      const baseLunarYear = Number(rawTarget.slice(0, 4))
      resolved =
        resolveLunarToSolarDateKey(baseLunarYear, lunarMonth, lunarDay) ??
        resolveLunarToSolarDateKey(baseLunarYear + 1, lunarMonth, lunarDay)
    } else {
      const todayYear = Number(todayKey.slice(0, 4))
      let fallback: string | null = null
      for (const ly of [todayYear - 1, todayYear, todayYear + 1]) {
        const candidate = resolveLunarToSolarDateKey(ly, lunarMonth, lunarDay)
        if (!candidate) continue
        fallback = candidate
        if (candidate >= todayKey) {
          resolved = candidate
          break
        }
      }
      if (!resolved) resolved = fallback
    }
    if (!resolved) {
      throw new Error(
        `无法将农历 ${lunarMonth} 月 ${lunarDay} 日换算为公历日期，请检查 lunarMonth（1–12）与 lunarDay（1–30）`
      )
    }
    targetDate = resolved
  } else {
    if (
      raw.targetDate === undefined ||
      raw.targetDate === null ||
      (typeof raw.targetDate === 'string' && !raw.targetDate.trim())
    ) {
      throw new Error(`repeatType 为「${repeatType}」时必须提供 targetDate（YYYY-MM-DD）`)
    }
    targetDate = resolveInputDate(raw.targetDate)
  }

  const now = Date.now()
  const item: CountdownDay = {
    id: createId('cd'),
    title,
    targetDate,
    emoji,
    repeatYearly: repeatType === 'yearly-solar' || repeatType === 'yearly-lunar',
    repeatType,
    lunarMonth,
    lunarDay,
    pinned,
    createdAt: now,
    updatedAt: now
  }
  db.saveCountdowns([...db.getCountdowns(), item])
  onMutate?.()
  const meta = computeCountdownMeta(item)
  return {
    ok: true,
    id: item.id,
    title: item.title,
    targetDate: item.targetDate,
    repeatType: item.repeatType || 'none',
    daysLeft: meta.daysLeft
  }
}

const TOOL_HANDLERS: Record<string, (params: Record<string, unknown>) => unknown> = {
  add_todo: handleAddTodo,
  list_todos: handleListTodos,
  complete_todo: handleCompleteTodo,
  delete_todo: handleDeleteTodo,
  add_countdown: handleAddCountdown
}

export function registerRijiMcpTools(): boolean {
  if (registered) return true
  if (!isRijiMcpAvailable()) return false
  const utools = window.utools
  try {
    for (const tool of RIJI_MCP_TOOL_LIST) {
      const handler = TOOL_HANDLERS[tool.name]
      if (!handler) continue
      utools.registerTool(tool.name, (params: Record<string, unknown> = {}) =>
        handler(params && typeof params === 'object' ? params : {})
      )
    }
    registered = true
    return true
  } catch {
    return false
  }
}
