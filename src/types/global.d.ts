// 全局环境声明：preload 桥接对象 + 无内置类型的 lunar-javascript 最小声明。
// 本文件保持为脚本（无顶层 import/export），以便合法使用 ambient `declare module`。

interface WindowServices {
  getLocalDataDir(): string
  readLocalJson(filename: string): unknown
  writeLocalJson(filename: string, data: unknown): boolean
  exportBackup(defaultName: string, content: string): BackupExportResult
  importBackup(): BackupImportFileResult
  onFloatAction(callback: (action: FloatAction) => void): () => void
}

interface DesktopBridge {
  dbGet(id: string): PlatformDbDoc | null
  dbPut(doc: PlatformDbDoc): PlatformDbResult
  dbRemove(docOrId: PlatformDbDoc | string): PlatformDbResult
  dbAllDocs(filter?: string | string[]): PlatformDbDoc[]
  dbBulkDocs(docs: PlatformDbDoc[]): PlatformDbResult[]
  readLocalJson(filename: string): unknown
  writeLocalJson(filename: string, data: unknown): boolean
  notify(body: string, routeCode?: string): void
  openFloat(snapshot: FloatSnapshot): boolean
  syncFloat(snapshot: FloatSnapshot): void
  sendFloatAck(sessionId: string): void
  closeFloat(): void
  isFloatOpen(): boolean
  onFloatAction(cb: (action: FloatAction) => void): () => void
  exportBackup(defaultName: string, content: string): BackupExportResult
  importBackup(): BackupImportFileResult
  showMain(): void
  restoreWindowSize(): void
  onRoute?(cb: (code: string) => void): () => void
}

interface Window {
  services?: WindowServices
  desktopBridge?: DesktopBridge
  floatBridge?: {
    onInit(cb: (payload: { localDataDir?: string; floatToken?: string; state?: FloatSnapshot }) => void): void
    onState(cb: (state: FloatSnapshot) => void): void
    onAck(cb: (payload: { sessionId?: string }) => void): void
    sendAction(action: FloatAction): void
    readFloatToken(localDataDir?: string): string | null
    appendPendingCompletion(localDataDir: string | undefined, record: PomodoroRecord): boolean
    reopenMain(): void
    notifyFallback(body: string): void
  }
}

declare module 'lunar-javascript' {
  export class Lunar {
    static fromYmd(lunarYear: number, lunarMonth: number, lunarDay: number): Lunar
    getFestivals(): string[]
    getJieQi(): string
    getDay(): number
    getDayYi(): string[]
    getDayJi(): string[]
    getSolar(): Solar
    getMonth(): number
    getMonthInChinese(): string
    getDayInChinese(): string
    getYearInGanZhi(): string
    getYearShengXiao(): string
  }

  export class Solar {
    static fromYmd(year: number, month: number, day: number): Solar
    getYear(): number
    getMonth(): number
    getDay(): number
    getLunar(): Lunar
    getFestivals(): string[]
  }

  export class Holiday {
    isWork(): boolean
    getName(): string
    getTarget(): string
  }

  export class HolidayUtil {
    static getHoliday(year: number, month: number, day: number): Holiday | null
  }
}
