import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Plus, TriangleAlert, Upload, Volume2, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { platform } from '../platform/index'
import * as db from '../services/db'
import { playGentleChime } from '../services/sound'
import { getTodayKey } from '../utils/date'
import type {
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
    <label className="field">
      <span className="field__label">{label}</span>
      <div className="duration-input">
        <input
          className="input input--number"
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
        <span className="duration-input__unit">分钟</span>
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
    <div className="setting-row">
      <div className="setting-row__text">
        <span className="setting-row__title">
          {label}
          {badge ? <span className="badge-soft">{badge}</span> : null}
        </span>
        {description ? <span className="setting-row__desc">{description}</span> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch${checked ? ' is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch__thumb" />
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

  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="modal__header">
          <div>
            <h2 className="modal__title" id="settings-title">
              设置
            </h2>
            <p className="modal__subtitle">偏好、专注标签与 JSON 备份</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭设置" title="关闭" onClick={onClose}>
            <X size={18} strokeWidth={1.9} />
          </button>
        </header>

        <div className="modal__body">
          <section className="settings-section">
            <h3 className="settings-section__title">番茄钟时长</h3>
            <div className="settings-grid">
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
            <p className="settings-hint">每项可设置 1–180 分钟，失焦或回车后自动保存。</p>

            <ToggleRow
              label="提示音"
              description="专注与倒计时结束时播放柔和的 Web Audio 合成提示音"
              checked={settings.pomodoro.soundEnabled}
              onChange={(checked) => updatePomodoro({ soundEnabled: checked })}
            />
            <div className="setting-inline">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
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
              label="启动计时自动弹出迷你悬浮"
              description="在 uTools 中开始番茄或倒计时时自动弹出置顶悬浮胶囊，避免隐藏主窗后计时被回收"
              badge={autoFloatBadge}
              checked={settings.pomodoro.autoFloat}
              onChange={(checked) => updatePomodoro({ autoFloat: checked })}
            />
          </section>

          <section className="settings-section">
            <h3 className="settings-section__title">专注标签</h3>
            <div className="tag-list">
              {settings.tags.map((tag) => (
                <span className="tag-chip" key={tag}>
                  <span>{tag}</span>
                  <button
                    type="button"
                    className="tag-chip__remove"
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
            <div className="tag-add">
              <input
                className="input"
                type="text"
                maxLength={16}
                placeholder="新增专注标签（≤ 16 字）"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addTag()
                }}
              />
              <button type="button" className="btn btn-ghost btn-sm" onClick={addTag}>
                <Plus size={14} strokeWidth={2} />
                <span>添加标签</span>
              </button>
            </div>
          </section>

          <section className="settings-section">
            <h3 className="settings-section__title">JSON 备份与恢复</h3>
            <p className="settings-hint">
              备份包含设置、倒数日、全部日期标记与番茄专注记录，uTools 与桌面客户端可互通导入。
            </p>
            <div className="backup-actions">
              <button type="button" className="btn btn-primary" onClick={handleExport}>
                <Download size={15} strokeWidth={1.9} />
                <span>导出 JSON 备份</span>
              </button>
              <button type="button" className="btn btn-ghost" onClick={handlePickImport}>
                <Upload size={15} strokeWidth={1.9} />
                <span>导入 JSON 备份</span>
              </button>
            </div>

            {pendingImport && (
              <div className="import-confirm">
                <div className="import-summary">
                  <CheckCircle2 size={16} strokeWidth={2} className="import-summary__icon" />
                  <div>
                    <div className="import-summary__title">备份校验通过，请确认导入方式</div>
                    <div className="import-summary__stats">
                      日期标记 {pendingImport.summary.marksCount} 条 · 番茄记录{' '}
                      {pendingImport.summary.pomodorosCount} 条 · 倒数日{' '}
                      {pendingImport.summary.countdownsCount} 条
                    </div>
                  </div>
                </div>

                <div className="radio-group" role="radiogroup" aria-label="导入方式">
                  <label className={`radio-option${importMode === 'merge' ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="import-mode"
                      value="merge"
                      checked={importMode === 'merge'}
                      onChange={() => {
                        setImportMode('merge')
                        setConfirmOverwrite(false)
                      }}
                    />
                    <span className="radio-option__text">
                      <strong>合并导入（保留历史）</strong>
                      <small>按记录 id 去重合并，只增补或更新备份中的数据，不删除现有其他月份记录。</small>
                    </span>
                  </label>
                  <label
                    className={`radio-option radio-option--danger${importMode === 'overwrite' ? ' is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="import-mode"
                      value="overwrite"
                      checked={importMode === 'overwrite'}
                      onChange={() => {
                        setImportMode('overwrite')
                        setConfirmOverwrite(false)
                      }}
                    />
                    <span className="radio-option__text">
                      <strong>覆盖导入（完整快照恢复，将清空备份外月份数据）</strong>
                      <small>以备份为唯一快照，删除未包含在备份中的历史月份数据，并同步到云端。</small>
                    </span>
                  </label>
                </div>

                {importMode === 'overwrite' && (
                  <div className="warning-box" role="alert">
                    <TriangleAlert size={15} strokeWidth={2} />
                    <span>
                      覆盖导入不可撤销：备份之外的所有月份标记、番茄记录与倒数日将被清空。确认后将需要再次点击按钮二次确认。
                    </span>
                  </div>
                )}

                <div className="import-confirm__actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={cancelPendingImport}>
                    取消
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${importMode === 'overwrite' ? 'btn-danger' : 'btn-primary'}`}
                    onClick={handleConfirmImport}
                  >
                    {importMode === 'overwrite'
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

        <footer className="modal__footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            完成
          </button>
        </footer>
      </div>
    </div>
  )
}
