export interface ParsedPomodoroCommand {
  durationMin: number
  tag: string | null
}

export interface ParsedTimerCommand {
  durationSec: number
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
