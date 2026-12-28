import { Lunar, Solar, HolidayUtil } from 'lunar-javascript'
import { diffDays, formatDateKey, getTodayKey, pad2 } from '../utils/date'
import type {
  CalendarCell,
  DayDetailMeta,
  HolidayBadge,
  LunarTextKind,
  NextHolidayInfo
} from '../types/riji'

const WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

interface LunarInfo {
  solar: Solar
  lunar: ReturnType<Solar['getLunar']>
  holidayBadge: HolidayBadge | null
  holidayName: string | null
  solarTerm: string | null
  festivals: string[]
  lunarText: string
  lunarKind: LunarTextKind
}

function computeDayLunarInfo(year: number, month: number, day: number): LunarInfo {
  const solar = Solar.fromYmd(year, month, day)
  const lunar = solar.getLunar()
  const holiday = HolidayUtil.getHoliday(year, month, day)

  const holidayBadge: HolidayBadge | null = holiday ? (holiday.isWork() ? '班' : '休') : null
  const holidayName = holiday ? holiday.getName() : null
  const isExactHolidayTarget =
    holiday !== null && !holiday.isWork() && holiday.getTarget() === `${year}-${pad2(month)}-${pad2(day)}`

  const solarFestivals = solar.getFestivals() || []
  const lunarFestivals = lunar.getFestivals() || []
  const solarTerm = lunar.getJieQi() || null

  let lunarText = lunar.getDay() === 1 ? `${lunar.getMonthInChinese()}月` : lunar.getDayInChinese()
  let lunarKind: LunarTextKind = 'lunar'

  if (isExactHolidayTarget && holidayName) {
    lunarText = holidayName
    lunarKind = 'festival'
  } else if (lunarFestivals.length > 0) {
    lunarText = lunarFestivals[0]
    lunarKind = 'festival'
  } else if (solarFestivals.length > 0) {
    lunarText = solarFestivals[0]
    lunarKind = 'festival'
  } else if (solarTerm) {
    lunarText = solarTerm
    lunarKind = 'solarTerm'
  }

  const festivals = [
    ...new Set([
      ...(isExactHolidayTarget && holidayName ? [holidayName] : []),
      ...lunarFestivals,
      ...solarFestivals
    ])
  ]

  return {
    solar,
    lunar,
    holidayBadge,
    holidayName,
    solarTerm,
    festivals,
    lunarText,
    lunarKind
  }
}

export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const todayKey = getTodayKey()
  const firstOfMonth = new Date(year, month - 1, 1, 12, 0, 0, 0)
  // Monday-first offset: Mon=0, Tue=1, ..., Sun=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7
  const gridStart = new Date(year, month - 1, 1 - startOffset, 12, 0, 0, 0)

  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i, 12, 0, 0, 0)
    const y = d.getFullYear()
    const m = d.getMonth() + 1
    const day = d.getDate()
    const dateKey = formatDateKey(d)
    const dayOfWeek = d.getDay()
    const info = computeDayLunarInfo(y, m, day)

    cells.push({
      dateKey,
      year: y,
      month: m,
      day,
      isCurrentMonth: y === year && m === month,
      isToday: dateKey === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      lunarText: info.lunarText,
      lunarKind: info.lunarKind,
      holidayBadge: info.holidayBadge,
      holidayName: info.holidayName
    })
  }
  return cells
}

export function getDayDetailMeta(dateKey: string, todayKey: string = getTodayKey()): DayDetailMeta {
  const [year, month, day] = String(dateKey).split('-').map(Number)
  const d = new Date(year, month - 1, day, 12, 0, 0, 0)
  const info = computeDayLunarInfo(year, month, day)
  const offsetFromToday = diffDays(todayKey, dateKey)

  let offsetLabel = '今天'
  if (offsetFromToday > 0) offsetLabel = `${offsetFromToday} 天后`
  else if (offsetFromToday < 0) offsetLabel = `${Math.abs(offsetFromToday)} 天前`

  const yi = (info.lunar.getDayYi() || []).map((s) => String(s).trim()).filter(Boolean)
  const ji = (info.lunar.getDayJi() || []).map((s) => String(s).trim()).filter(Boolean)

  return {
    dateKey,
    solarLabel: `${year}年${month}月${day}日`,
    shortSolarLabel: `${month}月${day}日`,
    weekdayLabel: WEEKDAY_NAMES[d.getDay()],
    lunarFullLabel: `农历${info.lunar.getMonthInChinese()}月${info.lunar.getDayInChinese()}`,
    ganzhiLabel: `${info.lunar.getYearInGanZhi()}年（${info.lunar.getYearShengXiao()}）`,
    solarTerm: info.solarTerm,
    festivals: info.festivals,
    holidayBadge: info.holidayBadge,
    holidayName: info.holidayName,
    offsetFromToday,
    offsetLabel,
    yi,
    ji
  }
}

export function resolveLunarToSolarDateKey(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number
): string | null {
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

export function getNextLegalHoliday(todayKey: string = getTodayKey()): NextHolidayInfo | null {
  const [y, m, d] = todayKey.split('-').map(Number)
  const base = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0)

  const todayHoliday = HolidayUtil.getHoliday(y, m, d)
  if (todayHoliday && !todayHoliday.isWork()) {
    return {
      name: todayHoliday.getName(),
      dateKey: todayKey,
      daysLeft: 0,
      isOngoing: true
    }
  }

  for (let offset = 1; offset <= 366; offset++) {
    const cur = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, 12, 0, 0, 0)
    const cy = cur.getFullYear()
    const cm = cur.getMonth() + 1
    const cd = cur.getDate()
    const h = HolidayUtil.getHoliday(cy, cm, cd)
    if (h && !h.isWork()) {
      return {
        name: h.getName(),
        dateKey: formatDateKey(cur),
        daysLeft: offset,
        isOngoing: false
      }
    }
  }
  return null
}
