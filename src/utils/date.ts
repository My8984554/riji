import { Lunar, Solar } from 'lunar-javascript'
import type { CountdownDay, CountdownMeta, CountdownRepeat, IntervalSummary } from '../types/riji'

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = pad2(date.getMonth() + 1)
  const d = pad2(date.getDate())
  return `${y}-${m}-${d}`
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = String(dateKey).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0)
}

export function getMonthKey(dateOrKey: Date | string): string {
  if (typeof dateOrKey === 'string') {
    return dateOrKey.slice(0, 7)
  }
  return `${dateOrKey.getFullYear()}-${pad2(dateOrKey.getMonth() + 1)}`
}

export function getTodayKey(): string {
  return formatDateKey(new Date())
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey)
  const b = parseDateKey(toKey)
  const msPerDay = 24 * 60 * 60 * 1000
  return Math.round((b.getTime() - a.getTime()) / msPerDay)
}

export function formatIntervalSummary(startKey: string, endKey: string): IntervalSummary {
  const ordered: [string, string] = startKey <= endKey ? [startKey, endKey] : [endKey, startKey]
  const totalDays = Math.abs(diffDays(ordered[0], ordered[1]))
  const weeks = Math.floor(totalDays / 7)
  const remDays = totalDays % 7
  let detail = `共 ${totalDays} 天`
  if (weeks > 0) {
    detail += remDays > 0 ? `（${weeks} 周零 ${remDays} 天）` : `（整 ${weeks} 周）`
  }
  return {
    startKey: ordered[0],
    endKey: ordered[1],
    totalDays,
    weeks,
    remDays,
    text: `${ordered[0]} → ${ordered[1]}：${detail}`
  }
}

export function formatDurationMs(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  if (hours > 0) {
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
  }
  return `${pad2(minutes)}:${pad2(seconds)}`
}

export function formatTimeClock(ts: number): string {
  const d = new Date(ts)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function resolveYearlyDate(origYear: number, origMonth: number, origDay: number, targetYear: number): string {
  const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0
  const safeDay = origMonth === 2 && origDay === 29 && !isLeap ? 28 : origDay
  return `${targetYear}-${pad2(origMonth)}-${pad2(safeDay)}`
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0, 12, 0, 0, 0).getDate()
}

function resolveMonthlyDate(origDay: number, todayKey: string): string {
  let [year, month] = todayKey.split('-').map(Number)
  if (!year || !month) return todayKey
  let safeDay = Math.min(origDay, daysInMonth(year, month))
  let candidate = `${year}-${pad2(month)}-${pad2(safeDay)}`
  if (candidate < todayKey) {
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
    safeDay = Math.min(origDay, daysInMonth(year, month))
    candidate = `${year}-${pad2(month)}-${pad2(safeDay)}`
  }
  return candidate
}

function resolveLunarToSolarKey(lunarYear: number, lunarMonth: number, lunarDay: number): string | null {
  if (!lunarYear || !lunarMonth || !lunarDay) return null
  const attempt = (day: number): string | null => {
    try {
      const solar = Lunar.fromYmd(lunarYear, lunarMonth, day).getSolar()
      return `${solar.getYear()}-${pad2(solar.getMonth())}-${pad2(solar.getDay())}`
    } catch {
      return null
    }
  }
  const direct = attempt(lunarDay)
  if (direct) return direct
  return lunarDay > 29 ? attempt(29) : null
}

function resolveLunarFields(
  item: CountdownLike,
  origYear: number,
  origMonth: number,
  origDay: number
): { month: number; day: number } | null {
  if (item.lunarMonth && item.lunarDay) {
    return { month: item.lunarMonth, day: item.lunarDay }
  }
  if (!origYear || !origMonth || !origDay) return null
  try {
    const lunar = Solar.fromYmd(origYear, origMonth, origDay).getLunar()
    const month = Math.abs(lunar.getMonth())
    const day = lunar.getDay()
    if (!month || !day) return null
    return { month, day }
  } catch {
    return null
  }
}

type CountdownLike = Pick<CountdownDay, 'targetDate'> &
  Partial<Pick<CountdownDay, 'repeatYearly' | 'repeatType' | 'lunarMonth' | 'lunarDay'>>

function resolveRepeatType(item: CountdownLike): CountdownRepeat {
  if (item.repeatType) return item.repeatType
  return item.repeatYearly ? 'yearly-solar' : 'none'
}

export function computeCountdownMeta(item: CountdownLike, todayKey: string = getTodayKey()): CountdownMeta {
  const [origYear, origMonth, origDay] = String(item.targetDate || todayKey).split('-').map(Number)
  let effectiveDate: string = item.targetDate || todayKey
  let anniversaryYear: number | null = null
  const repeatType = resolveRepeatType(item)

  if (repeatType === 'monthly' && origDay) {
    effectiveDate = resolveMonthlyDate(origDay, todayKey)
  } else if (repeatType === 'yearly-solar' && origYear && origMonth && origDay) {
    const todayYear = Number(todayKey.slice(0, 4))
    let candidate = resolveYearlyDate(origYear, origMonth, origDay, todayYear)
    if (candidate < todayKey) {
      candidate = resolveYearlyDate(origYear, origMonth, origDay, todayYear + 1)
    }
    effectiveDate = candidate
    const effYear = Number(effectiveDate.slice(0, 4))
    if (effYear > origYear) {
      anniversaryYear = effYear - origYear
    }
  } else if (repeatType === 'yearly-lunar') {
    const fields = resolveLunarFields(item, origYear, origMonth, origDay)
    if (fields) {
      const todayYear = Number(todayKey.slice(0, 4))
      let candidate: string | null = null
      let lastResolved: string | null = null
      for (const lunarYear of [todayYear - 1, todayYear, todayYear + 1]) {
        const resolved = resolveLunarToSolarKey(lunarYear, fields.month, fields.day)
        if (!resolved) continue
        lastResolved = resolved
        if (resolved >= todayKey) {
          candidate = resolved
          break
        }
      }
      if (candidate || lastResolved) {
        effectiveDate = (candidate || lastResolved) as string
        const effYear = Number(effectiveDate.slice(0, 4))
        if (origYear && effYear > origYear) {
          anniversaryYear = effYear - origYear
        }
      }
    }
  }

  const daysLeft = diffDays(todayKey, effectiveDate)
  let status: CountdownMeta['status'] = 'upcoming'
  let label = `还有 ${daysLeft} 天`
  if (daysLeft === 0) {
    status = 'today'
    label = '就是今天'
  } else if (daysLeft < 0) {
    status = 'past'
    label = `已过去 ${Math.abs(daysLeft)} 天`
  }

  return {
    effectiveDate,
    daysLeft,
    status,
    label,
    anniversaryYear
  }
}

export function doesCountdownHitDate(
  item: CountdownLike | null | undefined,
  dateKey: string
): boolean {
  if (!item?.targetDate || !dateKey) return false
  const repeatType = resolveRepeatType(item)
  if (repeatType === 'none') {
    return item.targetDate === dateKey
  }
  const [origYear, origMonth, origDay] = item.targetDate.split('-').map(Number)
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!origYear || !y || y < origYear) return false
  if (repeatType === 'monthly') {
    if (!origDay || dateKey < item.targetDate) return false
    const safeDay = Math.min(origDay, daysInMonth(y, m))
    return `${y}-${pad2(m)}-${pad2(safeDay)}` === dateKey
  }
  if (repeatType === 'yearly-solar') {
    const resolved = resolveYearlyDate(origYear, origMonth, origDay, y)
    return resolved === `${y}-${pad2(m)}-${pad2(d)}`
  }
  if (repeatType === 'yearly-lunar') {
    const fields = resolveLunarFields(item, origYear, origMonth, origDay)
    if (!fields) return false
    for (const lunarYear of [y - 1, y, y + 1]) {
      if (resolveLunarToSolarKey(lunarYear, fields.month, fields.day) === dateKey) return true
    }
    return false
  }
  return false
}

export function createId(prefix: string = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export interface SmartCountdownPart {
  num: string
  unit?: string
}

export type CountdownDisplayMode = 'smart' | 'days' | 'weeks' | 'months'

/** 倒数纪念日卡片中层的数字拆分（支持智能 / 天数 / 周数 / 月数） */
export function formatSmartCountdownParts(
  daysLeft: number,
  displayMode: CountdownDisplayMode
): { parts: SmartCountdownPart[] } {
  if (daysLeft === 0) return { parts: [{ num: '今天' }] }
  const abs = Math.abs(daysLeft)

  if (displayMode === 'days') {
    return { parts: [{ num: String(abs), unit: '天' }] }
  }

  if (displayMode === 'weeks') {
    const weeks = Math.floor(abs / 7)
    const rem = abs % 7
    if (weeks === 0) {
      return { parts: [{ num: (abs / 7).toFixed(1), unit: '周' }] }
    }
    if (rem > 0) {
      return {
        parts: [
          { num: String(weeks), unit: '周' },
          { num: String(rem), unit: '天' }
        ]
      }
    }
    return { parts: [{ num: String(weeks), unit: '周' }] }
  }

  if (displayMode === 'months') {
    const months = Math.floor(abs / 30)
    const rem = abs % 30
    if (months === 0) {
      return { parts: [{ num: (abs / 30).toFixed(1), unit: '月' }] }
    }
    if (rem > 0) {
      return {
        parts: [
          { num: String(months), unit: '月' },
          { num: String(rem), unit: '天' }
        ]
      }
    }
    return { parts: [{ num: String(months), unit: '月' }] }
  }

  if (daysLeft > 0 && daysLeft < 30) return { parts: [{ num: String(daysLeft) }] }
  if (daysLeft >= 30) {
    const months = Math.floor(daysLeft / 30)
    const rem = daysLeft % 30
    if (rem > 0) {
      return {
        parts: [
          { num: String(months), unit: '月' },
          { num: String(rem), unit: '天' }
        ]
      }
    }
    return { parts: [{ num: String(months), unit: '月' }] }
  }

  if (abs < 7) return { parts: [{ num: String(abs), unit: '天' }] }
  const weeks = Math.floor(abs / 7)
  const rem = abs % 7
  if (rem > 0) {
    return {
      parts: [
        { num: String(weeks), unit: '周' },
        { num: String(rem), unit: '天' }
      ]
    }
  }
  return { parts: [{ num: String(weeks), unit: '周' }] }
}
