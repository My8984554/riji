import { useEffect, useState } from 'react'
import { Check, CheckCircle2, Download, Plus, TriangleAlert, Upload, Volume2, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { platform } from '../platform/index'
import * as db from '../services/db'
import { RIJI_MCP_TOOL_LIST } from '../services/mcpTools'
import { playGentleChime } from '../services/sound'
import { getTodayKey } from '../utils/date'
import type {
  AccentTheme,
  AmbientSoundKind,
  BackupImportMode,
  BackupPayload,
  BackupSummary
} from '../types/riji'

interface SettingsModalProps {
  open: boolean
  onClose: () => void
}

interface PendingImport {
  payload: BackupPayload
  summary: BackupSummary
}

const BTN_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border whitespace-nowrap transition-colors'
const BTN_GHOST = `${BTN_BASE} border-line bg-subtle font-medium text-ink hover:border-line-strong hover:bg-active`
const BTN_GHOST_SM = `${BTN_BASE} h-[30px] border-line bg-subtle px-[11px] text-xs font-medium text-ink hover:border-line-strong hover:bg-active`
const BTN_GHOST_7 = `${BTN_BASE} h-7 border-line bg-subtle px-[11px] text-[11.5px] font-medium text-ink hover:border-line-strong hover:bg-active`
const BTN_GHOST_LG = `${BTN_BASE} h-[34px] border-line bg-subtle px-3.5 text-[12.5px] font-medium text-ink hover:border-line-strong hover:bg-active`
const BTN_PRIMARY = `${BTN_BASE} h-[34px] border-transparent bg-accent px-3.5 text-[12.5px] font-medium text-white shadow-sm hover:bg-accent-hover`
const BTN_DANGER_SM = `${BTN_BASE} h-7 border-transparent bg-danger px-[11px] text-[11.5px] font-medium text-white shadow-sm hover:brightness-95`
const BTN_PRIMARY_SM = `${BTN_BASE} h-7 border-transparent bg-accent px-[11px] text-[11.5px] font-medium text-white shadow-sm hover:bg-accent-hover`
const INPUT_BASE =
  'w-full rounded-lg border border-line-strong bg-surface text-[12.5px] text-ink transition-[border-color,box-shadow] placeholder:text-faint hover:border-faint focus:border-accent focus:ring-[3px] focus:ring-accent-soft focus:outline-none'
const ICON_BTN =
  'inline-flex size-[30px] shrink-0 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:bg-hover hover:text-ink'

const ACCENT_OPTIONS: ReadonlyArray<{
  id: AccentTheme
  label: string
  hex: string
}> = [
  { id: 'blue', label: '克莱因蓝', hex: '#4772FA' },
  { id: 'emerald', label: '翡翠森绿', hex: '#189A6B' },
  { id: 'coral', label: '珊瑚落日', hex: '#E85D4A' },
  { id: 'slate', label: '极简石墨', hex: '#3B4252' }
]

const AMBIENT_OPTIONS: ReadonlyArray<{ id: AmbientSoundKind; label: string }> = [
  { id: 'off', label: '关闭' },
  { id: 'rain', label: '柔雨声' },
  { id: 'pink', label: '粉红噪音' },
  { id: 'breeze', label: '微风' }
]

interface DurationFieldProps {
  label: string
  value: number
  onCommit: (value: number) => void
}

function DurationField({ label, value, onCommit }: DurationFieldProps) {
  const [text, setText] = useState<string>(String(value))

  useEffect(() => {
    setText(String(value))
  }, [value])

  const commit = () => {
    const parsed = Number(text)
    const safe = Number.isFinite(parsed) ? Math.max(1, Math.min(180, Math.round(parsed))) : value
    setText(String(safe))
    if (safe !== value) onCommit(safe)
  }

  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[11.5px] font-semibold tracking-[0.02em] text-muted">{label}</span>
      <div className="relative flex items-center">
        <input
          className={`${INPUT_BASE} h-[34px] pr-[34px] pl-[11px] text-right font-mono tabular-nums`}
          type="number"
          min={1}
          max={180}
          step={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            }
          }}
        />
        <span className="pointer-events-none absolute right-2.5 text-[11px] text-faint">分钟</span>
      </div>
    </label>
  )
}

interface ToggleRowProps {
  label: string
  description?: string
  badge?: string
  checked: boolean
  onChange: (checked: boolean) => void
}

function ToggleRow({ label, description, badge, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
          {label}
          {badge ? (
            <span className="inline-flex h-[18px] items-center rounded-full bg-work-soft px-[7px] text-[10.5px] font-semibold whitespace-nowrap text-work">
              {badge}
            </span>
          ) : null}
        </span>
        {description ? (
          <span className="text-[11.5px] leading-[1.55] text-muted">{description}</span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`relative h-[22px] w-[38px] shrink-0 rounded-full border-none p-0 transition-colors ${
          checked ? 'bg-accent' : 'bg-line-strong'
        }`}
        onClick={() => onChange(!checked)}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-transform dark:bg-[#F1F3F5] ${
            checked ? 'translate-x-4' : ''
          }`}
        />
      </button>
    </div>
  )
}

export default function SettingsModal({ open, onClose }: SettingsModalProps) {
  const { settings, updateSettings, refreshAllData, pushToast } = useApp()
  const [newTag, setNewTag] = useState('')
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null)
  const [importMode, setImportMode] = useState<BackupImportMode>('merge')
  const [confirmOverwrite, setConfirmOverwrite] = useState(false)

  useEffect(() => {
    if (open) {
      setNewTag('')
      setPendingImport(null)
      setImportMode('merge')
      setConfirmOverwrite(false)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const updatePomodoro = (patch: Partial<typeof settings.pomodoro>) => {
    updateSettings({ pomodoro: { ...settings.pomodoro, ...patch } })
  }

  const addTag = () => {
    const tag = newTag.trim().slice(0, 16)
    if (!tag) return
    if (settings.tags.includes(tag)) {
      pushToast(`标签「${tag}」已存在`, 'info')
      return
    }
    updateSettings({ tags: [...settings.tags, tag] })
    setNewTag('')
  }

  const removeTag = (tag: string) => {
    if (settings.tags.length <= 1) {
      pushToast('至少保留 1 个专注标签', 'warning')
      return
    }
    updateSettings({ tags: settings.tags.filter((t) => t !== tag) })
  }

  const handleExport = () => {
    try {
      const payload = db.exportAllBackup()
      const fileName = `riji-backup-${getTodayKey()}.json`
      const res = platform.backup.exportJson(fileName, JSON.stringify(payload, null, 2))
      if (res.canceled) return
      if (res.error) {
        pushToast(`导出失败：${res.error}`, 'error')
        return
      }
      pushToast(`已导出 JSON 备份${res.filePath ? `：${res.filePath}` : ''}`, 'success')
    } catch (err) {
      pushToast(`导出失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
    }
  }

  const handlePickImport = () => {
    try {
      const res = platform.backup.importJson()
      if (res.canceled) {
        if (res.error) pushToast(res.error, 'warning')
        return
      }
      if (res.error) {
        pushToast(res.error, 'error')
        return
      }
      const validation = db.validateBackupPayload(res.content)
      if (!validation.ok) {
        pushToast(validation.error, 'error')
        return
      }
      setPendingImport({ payload: validation.payload, summary: validation.summary })
      setImportMode('merge')
      setConfirmOverwrite(false)
    } catch (err) {
      pushToast(`读取备份失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
    }
  }

  const handleConfirmImport = () => {
    if (!pendingImport) return
    if (importMode === 'overwrite' && !confirmOverwrite) {
      setConfirmOverwrite(true)
      return
    }
    try {
      const res = db.importBackupPayload(pendingImport.payload, importMode)
      refreshAllData()
      if (importMode === 'overwrite') {
        pushToast(
          `覆盖导入完成：恢复 ${res.importedDocs} 份文档${res.deletedDocs > 0 ? `，清理 ${res.deletedDocs} 份备份外文档` : ''}`,
          'success'
        )
      } else {
        pushToast(`合并导入完成：共处理 ${res.importedDocs} 份文档，历史记录已保留`, 'success')
      }
      setPendingImport(null)
      setImportMode('merge')
      setConfirmOverwrite(false)
    } catch (err) {
      pushToast(`导入失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
    }
  }

  const cancelPendingImport = () => {
    setPendingImport(null)
    setImportMode('merge')
    setConfirmOverwrite(false)
  }

  const autoFloatBadge = platform.runtime === 'utools' ? undefined : '仅 uTools 生效'
  const mergeSelected = importMode === 'merge'
  const overwriteSelected = importMode === 'overwrite'

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-[#0A0E16]/42 p-5 backdrop-blur-[3px] dark:bg-black/60"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="flex max-h-[min(84vh,720px)] w-[min(640px,100%)] animate-modal-in flex-col overflow-hidden rounded-xl border border-line bg-elevated shadow-lg dark:shadow-black/60"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-[18px] pt-4 pb-3">
          <div>
            <h2 className="m-0 text-[15px] font-semibold text-ink" id="settings-title">
              设置
            </h2>
            <p className="mt-0.5 mb-0 text-[11.5px] text-muted">外观主题、专注偏好、标签与 JSON 备份</p>
          </div>
          <button type="button" className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border-none bg-black/[0.045] p-0 text-muted outline-none transition-colors hover:bg-black/[0.1] hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 dark:bg-white/[0.07] dark:hover:bg-white/[0.14]" aria-label="关闭设置" title="关闭 (Esc)" onClick={onClose}>
            <X size={15} strokeWidth={2.1} />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-[18px] py-4">
          <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3.5">
            <h3 className="m-0 text-[12.5px] font-semibold tracking-[0.02em] text-ink">外观与专注氛围</h3>

            <div className="flex flex-col gap-2">
              <span className="text-[11.5px] font-semibold tracking-[0.02em] text-muted">主题强调色</span>
              <div
                className="grid grid-cols-4 gap-2 max-[640px]:grid-cols-2"
                role="radiogroup"
                aria-label="主题强调色"
              >
                {ACCENT_OPTIONS.map((opt) => {
                  const active = settings.accentTheme === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-pressed={active}
                      className={`flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        active
                          ? 'border-accent bg-accent-soft'
                          : 'border-line bg-surface hover:border-line-strong hover:bg-hover'
                      }`}
                      title={`${opt.label} ${opt.hex}`}
                      onClick={() => {
                        updateSettings({ accentTheme: opt.id })
                        pushToast(`已切换主题：${opt.label}`, 'success')
                      }}
                    >
                      <span
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]"
                        style={{ backgroundColor: opt.hex }}
                        aria-hidden="true"
                      >
                        {active && <Check size={12} strokeWidth={2.8} className="text-white" />}
                      </span>
                      <span
                        className={`min-w-0 truncate text-[12px] ${
                          active ? 'font-semibold text-accent' : 'font-medium text-ink'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[11.5px] font-semibold tracking-[0.02em] text-muted">
                默认专注白噪音
              </span>
              <div
                className="flex flex-wrap gap-1.5"
                role="radiogroup"
                aria-label="默认专注白噪音"
              >
                {AMBIENT_OPTIONS.map((opt) => {
                  const active = settings.ambientSound === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-pressed={active}
                      className={`inline-flex h-7 items-center rounded-full border px-3 text-[11.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        active
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-hover'
                      }`}
                      onClick={() => updateSettings({ ambientSound: opt.id })}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
              <p className="m-0 text-[11.5px] leading-[1.6] text-muted">
                由 Web Audio 离线合成，在专注计时运行期间自动播放，暂停或结束自动停止。
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-3.5">
            <h3 className="m-0 text-[12.5px] font-semibold tracking-[0.02em] text-ink">番茄钟时长</h3>
            <div className="grid grid-cols-3 gap-2.5 max-[640px]:grid-cols-1">
              <DurationField
                label="专注"
                value={settings.pomodoro.focusMin}
                onCommit={(v) => updatePomodoro({ focusMin: v })}
              />
              <DurationField
                label="短休"
                value={settings.pomodoro.shortBreakMin}
                onCommit={(v) => updatePomodoro({ shortBreakMin: v })}
              />
              <DurationField
                label="长休"
                value={settings.pomodoro.longBreakMin}
                onCommit={(v) => updatePomodoro({ longBreakMin: v })}
              />
            </div>
            <p className="m-0 text-[11.5px] leading-[1.6] text-muted">每项可设置 1–180 分钟，失焦或回车后自动保存。</p>

            <ToggleRow
              label="提示音"
              description="专注与倒计时结束时播放柔和的 Web Audio 合成提示音"
              checked={settings.pomodoro.soundEnabled}
              onChange={(checked) => updatePomodoro({ soundEnabled: checked })}
            />
            <div className="mt-[-4px] flex items-center gap-2">
              <button
                type="button"
                className={BTN_GHOST_SM}
                onClick={() => {
                  playGentleChime()
                  pushToast('已试听提示音', 'info')
                }}
              >
                <Volume2 size={14} strokeWidth={1.9} />
                <span>试听提示音</span>
              </button>
            </div>

            <ToggleRow
              label="隐藏主窗时自动弹出迷你悬浮条"
              description="切到后台或按 Esc 隐藏主窗时自动浮出角落胶囊，持续保活番茄与倒计时"
              badge={autoFloatBadge}
              checked={settings.pomodoro.autoFloat}
              onChange={(checked) => updatePomodoro({ autoFloat: checked })}
            />
          </section>

          <section className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-3.5">
            <h3 className="m-0 text-[12.5px] font-semibold tracking-[0.02em] text-ink">专注标签</h3>
            <div className="flex flex-wrap gap-1.5">
              {settings.tags.map((tag) => (
                <span
                  className="inline-flex h-[26px] items-center gap-1 rounded-full bg-accent-soft pr-[5px] pl-2.5 text-xs font-medium text-accent"
                  key={tag}
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    className="inline-flex size-[18px] items-center justify-center rounded-full border-none bg-transparent p-0 text-inherit opacity-70 transition-colors hover:bg-active hover:opacity-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    aria-label={`删除标签 ${tag}`}
                    title={settings.tags.length <= 1 ? '至少保留 1 个标签' : '删除标签'}
                    disabled={settings.tags.length <= 1}
                    onClick={() => removeTag(tag)}
                  >
                    <X size={12} strokeWidth={2.2} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                className={`${INPUT_BASE} h-[34px] px-[11px]`}
                type="text"
                maxLength={16}
                placeholder="新增专注标签（≤ 16 字）"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addTag()
                }}
              />
              <button type="button" className={BTN_GHOST_SM} onClick={addTag}>
                <Plus size={14} strokeWidth={2} />
                <span>添加标签</span>
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[12.5px] font-semibold tracking-[0.02em] text-ink">
                AI / MCP 集成
              </h3>
              <span className="inline-flex h-[18px] items-center rounded-full bg-accent-soft px-[7px] text-[10.5px] font-semibold whitespace-nowrap text-accent">
                {RIJI_MCP_TOOL_LIST.length} 个工具
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RIJI_MCP_TOOL_LIST.map((tool) => (
                <span
                  key={tool.name}
                  title={tool.desc}
                  className="inline-flex h-6 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink transition-colors hover:border-line-strong hover:bg-hover"
                >
                  <span>{tool.label}</span>
                  <code className="font-mono text-[10px] text-muted">{tool.name}</code>
                </span>
              ))}
            </div>
            <p className="m-0 text-[11.5px] leading-[1.6] text-muted">
              uTools 设置 → AI 设置 → MCP 服务 开启后，外部大模型可直接管理日迹待办与倒数日
            </p>
          </section>

          <section className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-3.5">
            <h3 className="m-0 text-[12.5px] font-semibold tracking-[0.02em] text-ink">JSON 备份与恢复</h3>
            <p className="m-0 text-[11.5px] leading-[1.6] text-muted">
              备份包含设置、倒数日、全部日期标记与番茄专注记录，uTools 与桌面客户端可互通导入。
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BTN_PRIMARY} onClick={handleExport}>
                <Download size={15} strokeWidth={1.9} />
                <span>导出 JSON 备份</span>
              </button>
              <button type="button" className={BTN_GHOST_LG} onClick={handlePickImport}>
                <Upload size={15} strokeWidth={1.9} />
                <span>导入 JSON 备份</span>
              </button>
            </div>

            {pendingImport && (
              <div className="flex flex-col gap-2.5 rounded-lg border border-line-strong bg-subtle p-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-success" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink">备份校验通过，请确认导入方式</div>
                    <div className="mt-0.5 text-[11.5px] text-muted tabular-nums">
                      日期标记 {pendingImport.summary.marksCount} 条 · 番茄记录{' '}
                      {pendingImport.summary.pomodorosCount} 条 · 倒数日{' '}
                      {pendingImport.summary.countdownsCount} 条
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="导入方式">
                  <label
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-[9px] transition-colors ${
                      mergeSelected
                        ? 'border-accent bg-accent-soft'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <input
                      className="mt-0.5 size-3.5 shrink-0 accent-accent"
                      type="radio"
                      name="import-mode"
                      value="merge"
                      checked={mergeSelected}
                      onChange={() => {
                        setImportMode('merge')
                        setConfirmOverwrite(false)
                      }}
                    />
                    <span className="flex flex-col gap-0.5">
                      <strong className="text-[12.5px] font-semibold text-ink">合并导入（保留历史）</strong>
                      <small className="text-[11.5px] leading-[1.55] text-muted">
                        按记录 id 去重合并，只增补或更新备份中的数据，不删除现有其他月份记录。
                      </small>
                    </span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-[9px] transition-colors ${
                      overwriteSelected
                        ? 'border-danger bg-danger-soft'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <input
                      className="mt-0.5 size-3.5 shrink-0 accent-danger"
                      type="radio"
                      name="import-mode"
                      value="overwrite"
                      checked={overwriteSelected}
                      onChange={() => {
                        setImportMode('overwrite')
                        setConfirmOverwrite(false)
                      }}
                    />
                    <span className="flex flex-col gap-0.5">
                      <strong
                        className={`text-[12.5px] font-semibold ${
                          overwriteSelected ? 'text-danger' : 'text-ink'
                        }`}
                      >
                        覆盖导入（完整快照恢复，将清空备份外月份数据）
                      </strong>
                      <small className="text-[11.5px] leading-[1.55] text-muted">
                        以备份为唯一快照，删除未包含在备份中的历史月份数据，并同步到云端。
                      </small>
                    </span>
                  </label>
                </div>

                {overwriteSelected && (
                  <div
                    className="flex items-start gap-[7px] rounded-lg border border-warning-line bg-warning-bg px-2.5 py-[9px] text-[11.5px] leading-[1.6] font-medium text-warning"
                    role="alert"
                  >
                    <TriangleAlert size={15} strokeWidth={2} className="mt-px shrink-0" />
                    <span>
                      覆盖导入不可撤销：备份之外的所有月份标记、番茄记录与倒数日将被清空。确认后将需要再次点击按钮二次确认。
                    </span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button type="button" className={BTN_GHOST_7} onClick={cancelPendingImport}>
                    取消
                  </button>
                  <button
                    type="button"
                    className={overwriteSelected ? BTN_DANGER_SM : BTN_PRIMARY_SM}
                    onClick={handleConfirmImport}
                  >
                    {overwriteSelected
                      ? confirmOverwrite
                        ? '再次点击确认覆盖导入'
                        : '确认覆盖导入'
                      : '确认合并导入'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <footer className="flex justify-end gap-2 border-t border-line bg-surface px-[18px] py-3">
          <button type="button" className={BTN_GHOST_LG} onClick={onClose}>
            完成
          </button>
        </footer>
      </div>
    </div>
  )
}
