// 日迹 v1.0 统一领域类型契约
// 供 Stage 2 及后续所有视图/组件共用，禁止在业务模块内重复定义同义类型。

export type MainTab = 'todo' | 'calendar' | 'pomodoro' | 'timer' | 'countdown'

export type AccentTheme = 'blue' | 'emerald' | 'coral' | 'slate'

export type AmbientSoundKind = 'off' | 'rain' | 'pink' | 'breeze'

export interface NextHolidayInfo {
  name: string
  dateKey: string
  daysLeft: number
  isOngoing: boolean
}

export interface QuickTodoModalState {
  open: boolean
  dateKey: string
  editingMark: MarkItem | null
}

export interface MainPushResultItem {
  icon?: string
  text: string
  title?: string
}

export type PomodoroMode = 'focus' | 'shortBreak' | 'longBreak'

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed'

export type ToastType = 'info' | 'success' | 'error' | 'warning'

export type BackupImportMode = 'merge' | 'overwrite'

export type WindowMode = 'main' | 'detach'

export type RuntimeKind = 'utools' | 'desktop' | 'web'

export type LunarTextKind = 'lunar' | 'festival' | 'solarTerm'

export type HolidayBadge = '休' | '班'

export type CountdownStatus = 'upcoming' | 'today' | 'past'

export type CountdownRepeat = 'none' | 'monthly' | 'yearly-solar' | 'yearly-lunar'

/** 日期标记（按日期分桶存储在 riji/marks/YYYY-MM） */
export interface MarkItem {
  id: string
  title: string
  note?: string
  color?: string
  emoji?: string
  done?: boolean
  createdAt: number
  updatedAt: number
}

/** 新建/编辑标记时的入参（id 缺省时由调用方生成） */
export type MarkDraft = Omit<MarkItem, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string
  createdAt?: number
  updatedAt?: number
}

/** 已完成番茄专注记录（id = sessionId，幂等归档键） */
export interface PomodoroRecord {
  id: string
  dateKey?: string
  durationMin: number
  tag: string
  startedAt: number
  completedAt: number
}

/** 长时倒数日 / 纪念日 */
export interface CountdownDay {
  id: string
  title: string
  targetDate: string
  emoji?: string
  color?: string
  repeatYearly: boolean
  repeatType?: CountdownRepeat
  lunarMonth?: number
  lunarDay?: number
  pinned: boolean
  createdAt: number
  updatedAt: number
}

/** 新建/编辑倒数日时的入参（id / 时间戳缺省时由调用方生成） */
export type CountdownDraft = Omit<CountdownDay, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string
  createdAt?: number
  updatedAt?: number
}

/** 番茄钟偏好设置 */
export interface PomodoroSettings {
  focusMin: number
  shortBreakMin: number
  longBreakMin: number
  soundEnabled: boolean
  autoFloat: boolean
}

/** 全局设置（riji/settings） */
export interface RijiSettings {
  schemaVersion: number
  pomodoro: PomodoroSettings
  tags: string[]
  accentTheme: AccentTheme
  ambientSound: AmbientSoundKind
  updatedAt: number
}

/** updateSettings 的入参（局部合并） */
export interface SettingsPatch {
  pomodoro?: Partial<PomodoroSettings>
  tags?: string[]
  accentTheme?: AccentTheme
  ambientSound?: AmbientSoundKind
}

/** 当前番茄钟运行态 */
export interface PomodoroState {
  mode: PomodoroMode
  status: TimerStatus
  durationMs: number
  remainingMs: number
  endAt: number | null
  tag: string
  sessionId: string | null
  startedAt: number | null
}

/** 启动番茄钟时的覆盖参数 */
export interface StartPomodoroOverride {
  mode?: PomodoroMode
  durationMin?: number
  tag?: string | null
}

/** 短时倒计时条目（多任务并行） */
export interface ShortTimerItem {
  id: string
  sessionId: string
  title: string
  durationMs: number
  remainingMs: number
  status: TimerStatus
  endAt: number | null
  createdAt: number
}

/** addShortTimer 入参 */
export interface AddShortTimerInput {
  durationSec: number
  title?: string
  autoStart?: boolean
}

/** 快捷正则「番茄 25」在已有运行中专注时的待确认项 */
export interface PendingRegexPomo {
  durationMin: number
  tag: string | null
  raw: string
}

/** 主窗 → 悬浮胶囊的完整运行态快照 */
export interface FloatSnapshot {
  primaryKey: string
  pomodoro: PomodoroState
  shortTimers: ShortTimerItem[]
  soundEnabled: boolean
  accentTheme: AccentTheme
}

/** 悬浮胶囊 → 主窗的动作 */
export interface FloatAction {
  type: 'toggle' | 'reset' | 'open-main' | 'completed' | 'close'
  kind?: 'pomodoro' | 'timer'
  timerId?: string
  sessionId?: string
  mode?: PomodoroMode
  tag?: string
  durationMin?: number
  startedAt?: number
  completedAt?: number
  label?: string
}

/** runtime-timers.json 本地瞬态文件结构 */
export interface RuntimeTimersFile {
  pomodoro?: PomodoroState
  shortTimers?: ShortTimerItem[]
  savedAt?: number
}

/** 统一 JSON 备份载荷 */
export interface BackupPayload {
  app: 'riji'
  schemaVersion: number
  exportedAt: string
  data: {
    settings: RijiSettings
    countdowns: CountdownDay[]
    marksByMonth: Record<string, Record<string, MarkItem[]>>
    pomodorosByMonth: Record<string, Record<string, PomodoroRecord[]>>
  }
}

/** 备份校验通过后的统计摘要 */
export interface BackupSummary {
  marksCount: number
  pomodorosCount: number
  countdownsCount: number
}

/** validateBackupPayload 的可辨识联合返回 */
export type BackupValidationResult =
  | { ok: true; payload: BackupPayload; summary: BackupSummary }
  | { ok: false; error: string }

/** importBackupPayload 的返回 */
export interface BackupImportResult {
  importedDocs: number
  deletedDocs: number
}

export type MarksByDay = Record<string, MarkItem[]>
export type MarksByMonth = Record<string, MarksByDay>
export type PomodorosByDay = Record<string, PomodoroRecord[]>
export type PomodorosByMonth = Record<string, PomodorosByDay>

/** theme.onChange 回调 */
export type ThemeChangeListener = (isDark: boolean) => void

/** 单个月历格 */
export interface CalendarCell {
  dateKey: string
  year: number
  month: number
  day: number
  isCurrentMonth: boolean
  isToday: boolean
  isWeekend: boolean
  lunarText: string
  lunarKind: LunarTextKind
  holidayBadge: HolidayBadge | null
  holidayName: string | null
}

/** 右侧当日详情头部元信息 */
export interface DayDetailMeta {
  dateKey: string
  solarLabel: string
  shortSolarLabel: string
  weekdayLabel: string
  lunarFullLabel: string
  ganzhiLabel: string
  solarTerm: string | null
  festivals: string[]
  holidayBadge: HolidayBadge | null
  holidayName: string | null
  offsetFromToday: number
  offsetLabel: string
  yi: string[]
  ji: string[]
}

/** 倒数日实时推算结果 */
export interface CountdownMeta {
  effectiveDate: string
  daysLeft: number
  status: CountdownStatus
  label: string
  anniversaryYear: number | null
}

/** 两日区间间隔摘要 */
export interface IntervalSummary {
  startKey: string
  endKey: string
  totalDays: number
  weeks: number
  remDays: number
  text: string
}

/** Toast 条目 */
export interface ToastItem {
  id: string
  message: string
  type: ToastType
}

/** 快捷指令进入事件（与 uTools PluginEnterAction 结构兼容） */
export interface PluginEnterActionPayload {
  code: string
  type: 'text' | 'img' | 'files' | 'regex' | 'over' | 'window'
  payload: string | object
  from?: string
  option?: {
    text?: string
  }
}

/** uTools db / 桌面端本地 JSON 文档（同构，兼容 utools DbDoc） */
export interface PlatformDbDoc {
  _id: string
  _rev?: string
  _deleted?: boolean
  [key: string]: unknown
}

export interface PlatformDbResult {
  id: string
  rev?: string
  ok?: boolean
  error?: boolean
  name?: string
  message?: string
}

export interface PlatformDb {
  get(id: string): PlatformDbDoc | null
  put(doc: PlatformDbDoc): PlatformDbResult
  remove(docOrId: PlatformDbDoc | string): PlatformDbResult
  allDocs(filter?: string | string[]): PlatformDbDoc[]
  bulkDocs(docs: PlatformDbDoc[]): PlatformDbResult[]
  onExternalChange(cb: (docs: PlatformDbDoc[]) => void): () => void
}

export interface PlatformLocalState {
  read(filename: string): unknown
  write(filename: string, data: unknown): boolean
}

export interface BackupExportResult {
  canceled: boolean
  filePath?: string
  error?: string
}

export interface BackupImportFileResult {
  canceled: boolean
  content?: string
  filePath?: string
  error?: string
}

export interface PlatformFloat {
  open(snapshot: FloatSnapshot): boolean
  sync(snapshot: FloatSnapshot): void
  sendAck(sessionId: string): void
  close(): void
  isOpen(): boolean
  onAction(cb: (action: FloatAction) => void): () => void
  getToken?(): string | null
}

export interface PlatformBackup {
  exportJson(defaultName: string, content: string): BackupExportResult
  importJson(): BackupImportFileResult
}

export interface PlatformWindow {
  getMode(): WindowMode
  onDetach(cb: () => void): () => void
  showMain(): void
  restoreSize: (() => void) | null
  setSubInput(onChange: (text: string) => void, placeholder?: string, isFocus?: boolean): void
  removeSubInput(): void
}

export interface PlatformLifecycle {
  onEnter(cb: (action: PluginEnterActionPayload) => void): () => void
  onOut(cb: (isKill: boolean) => void): () => void
  onMainPush(
    cb: (action: PluginEnterActionPayload) => MainPushResultItem[],
    onSelect?: (action: PluginEnterActionPayload) => boolean | undefined
  ): () => void
}

export interface PlatformTheme {
  isDark(): boolean
  onChange(cb: ThemeChangeListener): () => void
}

/** 跨端统一平台适配接口（uTools / Electron 桌面 / 纯浏览器预览） */
export interface PlatformAdapter {
  runtime: RuntimeKind
  db: PlatformDb
  localState: PlatformLocalState
  notify(body: string, routeCode?: string): void
  float: PlatformFloat
  backup: PlatformBackup
  window: PlatformWindow
  lifecycle: PlatformLifecycle
  theme: PlatformTheme
}
