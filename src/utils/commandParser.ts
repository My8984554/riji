import { formatDateKey, getTodayKey, pad2, parseDateKey } from './date'

export interface ParsedPomodoroCommand {
  durationMin: number
  tag: string | null
}

export interface ParsedTimerCommand {
  durationSec: number
  title: string
}

export interface ParsedTodoCommand {
  dateKey: string
  title: string
}

export function parsePomodoroCommand(input: unknown): ParsedPomodoroCommand | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  const match = trimmed.match(/^(?:番茄钟?|pomo)\s+(\d{1,3})(?:[m分]|分钟)?(?:\s+(.+))?$/i)
  if (!match) return null

  const durationMin = Number(match[1])
  if (!Number.isFinite(durationMin) || durationMin < 1 || durationMin > 180) {
    return null
  }
  const tag = match[2] ? match[2].trim().slice(0, 24) : null
  return { durationMin, tag: tag || null }
}

export function parseTimerCommand(input: unknown): ParsedTimerCommand | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  const match = trimmed.match(/^(?:倒计时|timer)\s+(\d{1,4})(s|秒钟?|m|分|分钟|h|时|小时)?(?:\s+(.+))?$/i)
  if (!match) return null

  const amount = Number(match[1])
  const unitRaw = (match[2] || 'm').toLowerCase()
  let multiplier = 60
  let unitLabel = '分钟'
  if (unitRaw === 's' || unitRaw.startsWith('秒')) {
    multiplier = 1
    unitLabel = '秒'
  } else if (unitRaw === 'h' || unitRaw.startsWith('时') || unitRaw.startsWith('小')) {
    multiplier = 3600
    unitLabel = '小时'
  }

  const durationSec = amount * multiplier
  if (!Number.isFinite(durationSec) || durationSec < 1 || durationSec > 86400) {
    return null
  }
  const customTitle = match[3] ? match[3].trim().slice(0, 40) : ''
  const title = customTitle || `${amount}${unitLabel}倒计时`
  return { durationSec, title }
}

const WEEKDAY_CHAR_MAP: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 7,
  天: 7
}

function addDays(baseKey: string, delta: number): string {
  const d = parseDateKey(baseKey)
  d.setDate(d.getDate() + delta)
  return formatDateKey(d)
}

function isValidSolarDate(year: number, month: number, day: number): boolean {
  if (year < 1901 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return false
  const dt = new Date(year, month - 1, day, 12, 0, 0, 0)
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day
}

export function parseTodoCommand(input: unknown, todayKey: string = getTodayKey()): ParsedTodoCommand | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  const prefixMatch = trimmed.match(/^(?:待办|记事|todo)\s+(.+)$/i)
  if (!prefixMatch) return null

  let rest = prefixMatch[1].trim()
  if (!rest) return null
  let dateKey = todayKey

  // 1. YYYY-MM-DD or YYYY/M/D
  const isoMatch = rest.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s+(.+)$/)
  if (isoMatch) {
    const y = Number(isoMatch[1])
    const m = Number(isoMatch[2])
    const d = Number(isoMatch[3])
    if (isValidSolarDate(y, m, d)) {
      dateKey = `${y}-${pad2(m)}-${pad2(d)}`
      rest = isoMatch[4].trim()
    }
  } else {
    // 2. M月D日 / M月D号
    const mdMatch = rest.match(/^(\d{1,2})月(\d{1,2})[日号]?\s+(.+)$/)
    if (mdMatch) {
      const y = Number(todayKey.slice(0, 4))
      const m = Number(mdMatch[1])
      const d = Number(mdMatch[2])
      if (isValidSolarDate(y, m, d) || isValidSolarDate(y + 1, m, d)) {
        let targetYear = y
        if (!isValidSolarDate(y, m, d)) {
          targetYear = y + 1
        } else if (`${y}-${pad2(m)}-${pad2(d)}` < todayKey && isValidSolarDate(y + 1, m, d)) {
          targetYear = y + 1
        }
        if (isValidSolarDate(targetYear, m, d)) {
          dateKey = `${targetYear}-${pad2(m)}-${pad2(d)}`
          rest = mdMatch[3].trim()
        }
      }
    } else {
      // 3. 今天 / 明天 / 后天 / 大后天
      const relMatch = rest.match(/^(今天|明天|后天|大后天)\s+(.+)$/)
      if (relMatch) {
        const deltaMap: Record<string, number> = { 今天: 0, 明天: 1, 后天: 2, 大后天: 3 }
        dateKey = addDays(todayKey, deltaMap[relMatch[1]] ?? 0)
        rest = relMatch[2].trim()
      } else {
        // 4. 周一..周日 / 下周一..下周日
        const wkMatch = rest.match(/^(下)?(?:周|星期)([一二三四五六日天])\s+(.+)$/)
        if (wkMatch) {
          const isNextWeek = Boolean(wkMatch[1])
          const targetIsoDow = WEEKDAY_CHAR_MAP[wkMatch[2]]
          const todayDate = parseDateKey(todayKey)
          const todayIsoDow = todayDate.getDay() === 0 ? 7 : todayDate.getDay()
          let delta = targetIsoDow - todayIsoDow
          if (isNextWeek) {
            delta += 7
          } else if (delta < 0) {
            delta += 7
          }
          dateKey = addDays(todayKey, delta)
          rest = wkMatch[3].trim()
        }
      }
    }
  }

  const title = rest.slice(0, 60).trim()
  if (!title) return null
  return { dateKey, title }
}
