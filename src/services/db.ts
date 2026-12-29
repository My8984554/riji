import { platform } from '../platform/index'
import { getMonthKey } from '../utils/date'
import type {
  AccentTheme,
  AmbientSoundKind,
  BackupImportMode,
  BackupImportResult,
  BackupPayload,
  BackupValidationResult,
  CountdownDay,
  MarkDraft,
  MarkItem,
  MarksByDay,
  MarksByMonth,
  PomodoroRecord,
  PomodorosByDay,
  PomodoroSettings,
  RijiSettings,
  SettingsPatch
} from '../types/riji'

export const BACKUP_SCHEMA_VERSION = 1

export const MARK_COLORS = [
  { id: 'coral', label: '珊瑚红', hex: '#E85D4A' },
  { id: 'amber', label: '琥珀橙', hex: '#E5902C' },
  { id: 'emerald', label: '翡翠绿', hex: '#1F9D6D' },
  { id: 'sky', label: '晴空蓝', hex: '#3B82F6' },
  { id: 'violet', label: '薰衣草', hex: '#8B5CF6' },
  { id: 'rose', label: '雾玫瑰', hex: '#D95B8A' }
]

export const QUICK_EMOJIS = ['✅', '🔥', '☕', '🏃', '📚', '💡', '🎉', '💊', '✈️', '🎯']

export const DEFAULT_SETTINGS: RijiSettings = {
  schemaVersion: 1,
  pomodoro: {
    focusMin: 25,
    shortBreakMin: 5,
    longBreakMin: 15,
    soundEnabled: true,
    autoFloat: true
  },
  tags: ['深度工作', '编码', '阅读', '学习', '复盘'],
  accentTheme: 'blue',
  ambientSound: 'off',
  updatedAt: 0
}

export const DOC_IDS = {
  settings: 'riji/settings',
  countdowns: 'riji/countdowns',
  marksPrefix: 'riji/marks/',
  pomodorosPrefix: 'riji/pomodoros/'
} as const

export interface ArchivePomodoroResult {
  inserted: boolean
  monthKey?: string
  items: PomodorosByDay
}

function normalizePomodoro(raw: unknown): PomodoroSettings {
  const partial = raw && typeof raw === 'object' ? (raw as Partial<PomodoroSettings>) : {}
  return { ...DEFAULT_SETTINGS.pomodoro, ...partial }
}

function normalizeTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const tags = raw.filter((t): t is string => typeof t === 'string')
    if (tags.length > 0) return tags
  }
  return [...DEFAULT_SETTINGS.tags]
}

function asMarksByDay(raw: unknown): MarksByDay {
  return raw && typeof raw === 'object' ? (raw as MarksByDay) : {}
}

function asPomodorosByDay(raw: unknown): PomodorosByDay {
  return raw && typeof raw === 'object' ? (raw as PomodorosByDay) : {}
}

function upsertDoc(
  id: string,
  mutator: (existing: import('../types/riji').PlatformDbDoc | null) => Record<string, unknown> | null,
  maxRetries: number = 3
): import('../types/riji').PlatformDbDoc | null {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const existing = platform.db.get(id)
    const nextBody = mutator(existing)
    if (nextBody === null) return existing
    const doc: import('../types/riji').PlatformDbDoc = {
      ...nextBody,
      _id: id,
      ...(existing?._rev ? { _rev: existing._rev } : {})
    }
    const res = platform.db.put(doc)
    if (res && res.ok) {
      return { ...doc, _rev: res.rev }
    }
    if (!res?.error || res.name !== 'conflict') {
      return { ...doc }
    }
  }
  return platform.db.get(id)
}

function normalizeAccentTheme(raw: unknown): AccentTheme {
  if (raw === 'blue' || raw === 'emerald' || raw === 'coral' || raw === 'slate') return raw
  return DEFAULT_SETTINGS.accentTheme
}

function normalizeAmbientSound(raw: unknown): AmbientSoundKind {
  if (raw === 'off' || raw === 'rain' || raw === 'pink' || raw === 'breeze') return raw
  return DEFAULT_SETTINGS.ambientSound
}

export function getSettings(): RijiSettings {
  const doc = platform.db.get(DOC_IDS.settings)
  if (!doc) return structuredClone(DEFAULT_SETTINGS)
  return {
    schemaVersion: 1,
    pomodoro: normalizePomodoro(doc.pomodoro),
    tags: normalizeTags(doc.tags),
    accentTheme: normalizeAccentTheme(doc.accentTheme),
    ambientSound: normalizeAmbientSound(doc.ambientSound),
    updatedAt: typeof doc.updatedAt === 'number' ? doc.updatedAt : 0
  }
}

export function saveSettings(patch: SettingsPatch): RijiSettings {
  const saved = upsertDoc(DOC_IDS.settings, (prev) => {
    const base: RijiSettings = prev
      ? {
          ...DEFAULT_SETTINGS,
          ...(prev as Partial<RijiSettings>),
          pomodoro: normalizePomodoro(prev.pomodoro),
          tags: normalizeTags(prev.tags),
          accentTheme: normalizeAccentTheme(prev.accentTheme),
          ambientSound: normalizeAmbientSound(prev.ambientSound)
        }
      : structuredClone(DEFAULT_SETTINGS)

    return {
      schemaVersion: 1,
      pomodoro: {
        ...base.pomodoro,
        ...(patch.pomodoro || {})
      },
      tags: Array.isArray(patch.tags) ? patch.tags : base.tags,
      accentTheme: patch.accentTheme ? normalizeAccentTheme(patch.accentTheme) : base.accentTheme,
      ambientSound: patch.ambientSound ? normalizeAmbientSound(patch.ambientSound) : base.ambientSound,
      updatedAt: Date.now()
    }
  })
  return {
    schemaVersion: 1,
    pomodoro: normalizePomodoro(saved?.pomodoro),
    tags: normalizeTags(saved?.tags),
    accentTheme: normalizeAccentTheme(saved?.accentTheme),
    ambientSound: normalizeAmbientSound(saved?.ambientSound),
    updatedAt: typeof saved?.updatedAt === 'number' ? saved.updatedAt : Date.now()
  }
}

export function getMonthMarks(monthKey: string): MarksByDay {
  const doc = platform.db.get(`${DOC_IDS.marksPrefix}${monthKey}`)
  return asMarksByDay(doc?.items)
}

export function getAllMarksMap(): MarksByMonth {
  const docs = platform.db.allDocs(DOC_IDS.marksPrefix) || []
  const map: MarksByMonth = {}
  for (const doc of docs) {
    if (!doc?._id?.startsWith(DOC_IDS.marksPrefix)) continue
    const mk = doc._id.slice(DOC_IDS.marksPrefix.length)
    map[mk] = asMarksByDay(doc.items)
  }
  return map
}

export function upsertMark(dateKey: string, mark: MarkDraft & { id: string }): MarksByDay {
  const monthKey = getMonthKey(dateKey)
  const docId = `${DOC_IDS.marksPrefix}${monthKey}`
  const saved = upsertDoc(docId, (prev) => {
    const items: MarksByDay = { ...asMarksByDay(prev?.items) }
    const dayList: MarkItem[] = Array.isArray(items[dateKey]) ? [...items[dateKey]] : []
    const idx = dayList.findIndex((m) => m.id === mark.id)
    if (idx >= 0) {
      dayList[idx] = { ...dayList[idx], ...mark, updatedAt: Date.now() }
    } else {
      dayList.push({ ...mark, createdAt: mark.createdAt || Date.now(), updatedAt: Date.now() })
    }
    items[dateKey] = dayList
    return { month: monthKey, items, updatedAt: Date.now() }
  })
  return asMarksByDay(saved?.items)
}

export function deleteMark(dateKey: string, markId: string): MarksByDay {
  const monthKey = getMonthKey(dateKey)
  const docId = `${DOC_IDS.marksPrefix}${monthKey}`
  const saved = upsertDoc(docId, (prev) => {
    const items: MarksByDay = { ...asMarksByDay(prev?.items) }
    const dayList: MarkItem[] = Array.isArray(items[dateKey])
      ? items[dateKey].filter((m) => m.id !== markId)
      : []
    if (dayList.length === 0) {
      delete items[dateKey]
    } else {
      items[dateKey] = dayList
    }
    return { month: monthKey, items, updatedAt: Date.now() }
  })
  return asMarksByDay(saved?.items)
}

export function getMonthPomodoros(monthKey: string): PomodorosByDay {
  const doc = platform.db.get(`${DOC_IDS.pomodorosPrefix}${monthKey}`)
  return asPomodorosByDay(doc?.items)
}

export function archivePomodoro(record: PomodoroRecord): ArchivePomodoroResult {
  if (!record?.id || !record?.dateKey) return { inserted: false, items: {} }
  const dateKey = record.dateKey
  const monthKey = getMonthKey(dateKey)
  const docId = `${DOC_IDS.pomodorosPrefix}${monthKey}`
  let inserted = false
  const saved = upsertDoc(docId, (prev) => {
    const items: PomodorosByDay = { ...asPomodorosByDay(prev?.items) }
    const dayList: PomodoroRecord[] = Array.isArray(items[dateKey]) ? [...items[dateKey]] : []
    if (dayList.some((p) => p.id === record.id)) {
      inserted = false
      return null
    }
    inserted = true
    dayList.push({
      id: record.id,
      durationMin: Number(record.durationMin) || 25,
      tag: record.tag || '深度工作',
      startedAt: record.startedAt || record.completedAt || Date.now(),
      completedAt: record.completedAt || Date.now()
    })
    dayList.sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0))
    items[dateKey] = dayList
    return { month: monthKey, items, updatedAt: Date.now() }
  })
  return { inserted, monthKey, items: asPomodorosByDay(saved?.items) }
}

export function getCountdowns(): CountdownDay[] {
  const doc = platform.db.get(DOC_IDS.countdowns)
  return Array.isArray(doc?.items) ? (doc.items as CountdownDay[]) : []
}

export function saveCountdowns(items: CountdownDay[]): CountdownDay[] {
  const saved = upsertDoc(DOC_IDS.countdowns, () => ({
    items: Array.isArray(items) ? items : [],
    updatedAt: Date.now()
  }))
  return Array.isArray(saved?.items) ? (saved.items as CountdownDay[]) : []
}

export function exportAllBackup(): BackupPayload {
  const allDocs = platform.db.allDocs('riji/') || []
  const marksByMonth: BackupPayload['data']['marksByMonth'] = {}
  const pomodorosByMonth: BackupPayload['data']['pomodorosByMonth'] = {}
  let settings: RijiSettings = getSettings()
  let countdowns: CountdownDay[] = getCountdowns()

  for (const doc of allDocs) {
    if (!doc?._id) continue
    if (doc._id === DOC_IDS.settings) {
      settings = {
        schemaVersion: 1,
        pomodoro: normalizePomodoro(doc.pomodoro),
        tags: normalizeTags(doc.tags),
        accentTheme: normalizeAccentTheme(doc.accentTheme),
        ambientSound: normalizeAmbientSound(doc.ambientSound),
        updatedAt: typeof doc.updatedAt === 'number' ? doc.updatedAt : 0
      }
    } else if (doc._id === DOC_IDS.countdowns) {
      countdowns = Array.isArray(doc.items) ? (doc.items as CountdownDay[]) : []
    } else if (doc._id.startsWith(DOC_IDS.marksPrefix)) {
      const m = doc._id.slice(DOC_IDS.marksPrefix.length)
      if (doc.items && typeof doc.items === 'object' && Object.keys(doc.items as object).length > 0) {
        marksByMonth[m] = doc.items as Record<string, MarkItem[]>
      }
    } else if (doc._id.startsWith(DOC_IDS.pomodorosPrefix)) {
      const m = doc._id.slice(DOC_IDS.pomodorosPrefix.length)
      if (doc.items && typeof doc.items === 'object' && Object.keys(doc.items as object).length > 0) {
        pomodorosByMonth[m] = doc.items as Record<string, PomodoroRecord[]>
      }
    }
  }

  return {
    app: 'riji',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings,
      countdowns,
      marksByMonth,
      pomodorosByMonth
    }
  }
}

function sanitizeCountdownList(raw: unknown): CountdownDay[] {
  if (!Array.isArray(raw)) return []
  const now = Date.now()
  const out: CountdownDay[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<CountdownDay>
    if (typeof rec.id !== 'string' || !rec.id.trim()) continue
    if (typeof rec.title !== 'string' || !rec.title.trim()) continue
    if (typeof rec.targetDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rec.targetDate)) continue
    out.push({
      id: rec.id,
      title: rec.title.slice(0, 60),
      targetDate: rec.targetDate,
      emoji: typeof rec.emoji === 'string' ? rec.emoji : undefined,
      color: typeof rec.color === 'string' ? rec.color : undefined,
      repeatYearly: Boolean(rec.repeatYearly),
      repeatType:
        rec.repeatType === 'none' ||
        rec.repeatType === 'monthly' ||
        rec.repeatType === 'yearly-solar' ||
        rec.repeatType === 'yearly-lunar'
          ? rec.repeatType
          : undefined,
      lunarMonth: typeof rec.lunarMonth === 'number' ? rec.lunarMonth : undefined,
      lunarDay: typeof rec.lunarDay === 'number' ? rec.lunarDay : undefined,
      pinned: Boolean(rec.pinned),
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : now,
      updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : now
    })
  }
  return out
}

function sanitizeMarksByDay(raw: unknown): MarksByDay {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const now = Date.now()
  const out: MarksByDay = {}
  for (const [dayKey, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || !Array.isArray(list)) continue
    const clean: MarkItem[] = []
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const m = item as Partial<MarkItem>
      if (typeof m.id !== 'string' || !m.id.trim()) continue
      if (typeof m.title !== 'string') continue
      clean.push({
        id: m.id,
        title: m.title.slice(0, 100),
        note: typeof m.note === 'string' ? m.note : undefined,
        emoji: typeof m.emoji === 'string' ? m.emoji : undefined,
        color: typeof m.color === 'string' ? m.color : undefined,
        done: Boolean(m.done),
        createdAt: typeof m.createdAt === 'number' ? m.createdAt : now,
        updatedAt: typeof m.updatedAt === 'number' ? m.updatedAt : now
      })
    }
    if (clean.length > 0) out[dayKey] = clean
  }
  return out
}

function sanitizePomodorosByDay(raw: unknown): PomodorosByDay {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const now = Date.now()
  const out: PomodorosByDay = {}
  for (const [dayKey, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || !Array.isArray(list)) continue
    const clean: PomodoroRecord[] = []
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const p = item as Partial<PomodoroRecord>
      if (typeof p.id !== 'string' || !p.id.trim()) continue
      clean.push({
        id: p.id,
        durationMin: typeof p.durationMin === 'number' && p.durationMin > 0 ? p.durationMin : 25,
        tag: typeof p.tag === 'string' && p.tag.trim() ? p.tag : '深度工作',
        startedAt: typeof p.startedAt === 'number' ? p.startedAt : now,
        completedAt: typeof p.completedAt === 'number' ? p.completedAt : now
      })
    }
    if (clean.length > 0) out[dayKey] = clean
  }
  return out
}

export function validateBackupPayload(rawText: unknown): BackupValidationResult {
  try {
    const parsed: unknown = typeof rawText === 'string' ? JSON.parse(rawText) : rawText
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '不是有效的日迹备份文件（缺少 app: "riji" 标识）' }
    }
    const candidate = parsed as { app?: unknown; data?: unknown }
    if (
      candidate.app !== 'riji' ||
      !candidate.data ||
      typeof candidate.data !== 'object' ||
      Array.isArray(candidate.data)
    ) {
      return { ok: false, error: '不是有效的日迹备份文件（缺少 app: "riji" 标识）' }
    }
    const data = candidate.data as Partial<BackupPayload['data']>
    if (data.countdowns !== undefined && !Array.isArray(data.countdowns)) {
      return { ok: false, error: '备份文件格式错误：countdowns 必须是数组' }
    }
    if (
      data.marksByMonth !== undefined &&
      (typeof data.marksByMonth !== 'object' || data.marksByMonth === null || Array.isArray(data.marksByMonth))
    ) {
      return { ok: false, error: '备份文件格式错误：marksByMonth 必须是对象' }
    }
    if (
      data.pomodorosByMonth !== undefined &&
      (typeof data.pomodorosByMonth !== 'object' ||
        data.pomodorosByMonth === null ||
        Array.isArray(data.pomodorosByMonth))
    ) {
      return { ok: false, error: '备份文件格式错误：pomodorosByMonth 必须是对象' }
    }

    const cleanCountdowns = sanitizeCountdownList(data.countdowns ?? [])
    const cleanMarksByMonth: BackupPayload['data']['marksByMonth'] = {}
    let marksCount = 0
    if (data.marksByMonth) {
      for (const [mk, monthObj] of Object.entries(data.marksByMonth as Record<string, unknown>)) {
        if (!/^\d{4}-\d{2}$/.test(mk)) continue
        const cleanDays = sanitizeMarksByDay(monthObj)
        const count = Object.values(cleanDays).reduce((acc, arr) => acc + arr.length, 0)
        if (count > 0) {
          cleanMarksByMonth[mk] = cleanDays
          marksCount += count
        }
      }
    }

    const cleanPomodorosByMonth: BackupPayload['data']['pomodorosByMonth'] = {}
    let pomodorosCount = 0
    if (data.pomodorosByMonth) {
      for (const [mk, monthObj] of Object.entries(data.pomodorosByMonth as Record<string, unknown>)) {
        if (!/^\d{4}-\d{2}$/.test(mk)) continue
        const cleanDays = sanitizePomodorosByDay(monthObj)
        const count = Object.values(cleanDays).reduce((acc, arr) => acc + arr.length, 0)
        if (count > 0) {
          cleanPomodorosByMonth[mk] = cleanDays
          pomodorosCount += count
        }
      }
    }

    const cleanSettings: RijiSettings = data.settings
      ? {
          schemaVersion: 1,
          pomodoro: normalizePomodoro(data.settings.pomodoro),
          tags: normalizeTags(data.settings.tags),
          accentTheme: normalizeAccentTheme(data.settings.accentTheme),
          ambientSound: normalizeAmbientSound(data.settings.ambientSound),
          updatedAt: typeof data.settings.updatedAt === 'number' ? data.settings.updatedAt : 0
        }
      : getSettings()

    const sanitizedPayload: BackupPayload = {
      app: 'riji',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt:
        typeof (parsed as { exportedAt?: unknown }).exportedAt === 'string'
          ? (parsed as { exportedAt: string }).exportedAt
          : new Date().toISOString(),
      data: {
        settings: cleanSettings,
        countdowns: cleanCountdowns,
        marksByMonth: cleanMarksByMonth,
        pomodorosByMonth: cleanPomodorosByMonth
      }
    }

    return {
      ok: true,
      payload: sanitizedPayload,
      summary: { marksCount, pomodorosCount, countdownsCount: cleanCountdowns.length }
    }
  } catch {
    return { ok: false, error: 'JSON 解析失败，请确认文件完整无损坏' }
  }
}

function mergeListById<T extends { id?: string; updatedAt?: number }>(
  existingList: T[] = [],
  incomingList: T[] = []
): T[] {
  const map = new Map<string, T>()
  for (const item of existingList) {
    if (item?.id) map.set(item.id, item)
  }
  for (const item of incomingList) {
    if (item?.id) {
      const prev = map.get(item.id)
      if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
        map.set(item.id, item)
      }
    }
  }
  return Array.from(map.values())
}

export function importBackupPayload(payload: BackupPayload, mode: BackupImportMode = 'merge'): BackupImportResult {
  const data = (payload?.data || {}) as Partial<BackupPayload['data']>
  const settings = data.settings
  const countdowns = data.countdowns ?? []
  const marksByMonth = data.marksByMonth ?? {}
  const pomodorosByMonth = data.pomodorosByMonth ?? {}

  const incomingIds = new Set<string>([DOC_IDS.settings, DOC_IDS.countdowns])
  for (const m of Object.keys(marksByMonth)) incomingIds.add(`${DOC_IDS.marksPrefix}${m}`)
  for (const m of Object.keys(pomodorosByMonth)) incomingIds.add(`${DOC_IDS.pomodorosPrefix}${m}`)

  let deletedDocs = 0
  if (mode === 'overwrite') {
    const existingAll = platform.db.allDocs('riji/') || []
    const toDelete = existingAll
      .filter((d) => Boolean(d?._id) && !incomingIds.has(d._id))
      .map((d) => ({ _id: d._id, _rev: d._rev, _deleted: true }))
    if (toDelete.length > 0) {
      platform.db.bulkDocs(toDelete)
      deletedDocs = toDelete.length
    }
  }

  let importedDocs = 0

  if (settings) {
    if (mode === 'overwrite') {
      upsertDoc(DOC_IDS.settings, () => ({
        schemaVersion: 1,
        pomodoro: normalizePomodoro(settings.pomodoro),
        tags: Array.isArray(settings.tags) && settings.tags.length ? settings.tags : [...DEFAULT_SETTINGS.tags],
        accentTheme: normalizeAccentTheme(settings.accentTheme),
        ambientSound: normalizeAmbientSound(settings.ambientSound),
        updatedAt: Date.now()
      }))
    } else {
      const cur = getSettings()
      const mergedTags = Array.from(new Set([...(cur.tags || []), ...(settings.tags || [])]))
      saveSettings({
        pomodoro: { ...cur.pomodoro, ...(settings.pomodoro || {}) },
        tags: mergedTags,
        accentTheme:
          settings.accentTheme !== undefined
            ? normalizeAccentTheme(settings.accentTheme)
            : cur.accentTheme,
        ambientSound:
          settings.ambientSound !== undefined
            ? normalizeAmbientSound(settings.ambientSound)
            : cur.ambientSound
      })
    }
    importedDocs++
  }

  if (mode === 'overwrite') {
    saveCountdowns(sanitizeCountdownList(countdowns))
  } else {
    saveCountdowns(mergeListById(getCountdowns(), sanitizeCountdownList(countdowns)))
  }
  importedDocs++

  for (const [monthKey, incomingDaysRaw] of Object.entries(marksByMonth)) {
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue
    const incomingDays = sanitizeMarksByDay(incomingDaysRaw)
    if (Object.keys(incomingDays).length === 0) continue
    const docId = `${DOC_IDS.marksPrefix}${monthKey}`
    upsertDoc(docId, (prev) => {
      if (mode === 'overwrite') {
        return { month: monthKey, items: incomingDays, updatedAt: Date.now() }
      }
      const merged: MarksByDay = { ...asMarksByDay(prev?.items) }
      for (const [dayKey, dayList] of Object.entries(incomingDays)) {
        merged[dayKey] = mergeListById(merged[dayKey] || [], dayList)
      }
      return { month: monthKey, items: merged, updatedAt: Date.now() }
    })
    importedDocs++
  }

  for (const [monthKey, incomingDaysRaw] of Object.entries(pomodorosByMonth)) {
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue
    const incomingDays = sanitizePomodorosByDay(incomingDaysRaw)
    if (Object.keys(incomingDays).length === 0) continue
    const docId = `${DOC_IDS.pomodorosPrefix}${monthKey}`
    upsertDoc(docId, (prev) => {
      if (mode === 'overwrite') {
        return { month: monthKey, items: incomingDays, updatedAt: Date.now() }
      }
      const merged: PomodorosByDay = { ...asPomodorosByDay(prev?.items) }
      for (const [dayKey, dayList] of Object.entries(incomingDays)) {
        merged[dayKey] = mergeListById(merged[dayKey] || [], dayList)
      }
      return { month: monthKey, items: merged, updatedAt: Date.now() }
    })
    importedDocs++
  }

  return { importedDocs, deletedDocs }
}
