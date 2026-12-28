import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Pencil, Plus, Timer, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { getDayDetailMeta } from '../../services/calendarEngine'
import { MARK_COLORS, QUICK_EMOJIS } from '../../services/db'
import {
  computeCountdownMeta,
  doesCountdownHitDate,
  formatTimeClock,
  getMonthKey,
  getTodayKey
} from '../../utils/date'
import type { CountdownDay, CountdownMeta, MarkItem } from '../../types/riji'

interface HitInfo {
  item: CountdownDay
  meta: CountdownMeta
  anniversary: number | null
}

export default function DayDetailPanel() {
  const {
    selectedDateKey,
    marksByMonth,
    addOrUpdateMark,
    removeMark,
    pomodorosByMonth,
    countdowns,
    pomodoro,
    setActiveTab,
    setCountdownSubTab,
    startPomodoro,
    pushToast
  } = useApp()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [color, setColor] = useState<string>(MARK_COLORS[0].hex)
  const [emoji, setEmoji] = useState('')

  const meta = useMemo(() => getDayDetailMeta(selectedDateKey), [selectedDateKey])
  const todayKey = getTodayKey()
  const monthKey = getMonthKey(selectedDateKey)
  const marks = marksByMonth[monthKey]?.[selectedDateKey] ?? []
  const records = useMemo(
    () =>
      [...(pomodorosByMonth[monthKey]?.[selectedDateKey] ?? [])].sort(
        (a, b) => a.completedAt - b.completedAt
      ),
    [pomodorosByMonth, monthKey, selectedDateKey]
  )

  const hits = useMemo<HitInfo[]>(() => {
    const selectedYear = Number(selectedDateKey.slice(0, 4))
    return countdowns
      .filter((cd) => doesCountdownHitDate(cd, selectedDateKey))
      .map((cd) => {
        const origYear = Number(String(cd.targetDate).slice(0, 4))
        const anniversary =
          cd.repeatYearly && origYear > 0 && selectedYear > origYear
            ? selectedYear - origYear
            : null
        return { item: cd, meta: computeCountdownMeta(cd, todayKey), anniversary }
      })
  }, [countdowns, selectedDateKey, todayKey])

  const totalFocusMin = records.reduce((sum, rec) => sum + (Number(rec.durationMin) || 0), 0)

  // 切换日期时收起并重置表单，避免跨日期误写
  useEffect(() => {
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
  }, [selectedDateKey])

  const closeForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
  }

  const openCreate = () => {
    setEditingId(null)
    setTitle('')
    setNote('')
    setColor(MARK_COLORS[0].hex)
    setEmoji('')
    setFormOpen(true)
  }

  const openEdit = (mark: MarkItem) => {
    setEditingId(mark.id)
    setTitle(mark.title)
    setNote(mark.note || '')
    setColor(mark.color || MARK_COLORS[0].hex)
    setEmoji(mark.emoji || '')
    setFormOpen(true)
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      pushToast('请先填写标记标题', 'warning')
      return
    }
    addOrUpdateMark(selectedDateKey, {
      ...(editingId ? { id: editingId } : {}),
      title: cleanTitle,
      note: note.trim() || undefined,
      color,
      emoji: emoji.trim() || undefined
    })
    pushToast(editingId ? '已更新标记' : '已添加标记', 'success')
    closeForm()
  }

  const handleDeleteMark = (mark: MarkItem) => {
    removeMark(selectedDateKey, mark.id)
    pushToast('已删除标记', 'info')
  }

  const handleOpenCountdown = () => {
    setActiveTab('countdown')
    setCountdownSubTab('long')
  }

  const handleStartPomodoro = () => {
    setActiveTab('pomodoro')
    if (pomodoro.status === 'idle') startPomodoro()
  }

  return (
    <aside className="day-panel" aria-label="当日详情">
      <header className="day-panel__header">
        <div className="day-panel__headline">
          <h2 className="day-panel__solar">{meta.solarLabel}</h2>
          <span className="day-panel__weekday">{meta.weekdayLabel}</span>
          <span className={`day-panel__offset${meta.offsetFromToday === 0 ? ' is-today' : ''}`}>
            {meta.offsetLabel}
          </span>
        </div>
        <div className="day-panel__lunar">
          <span>{meta.lunarFullLabel}</span>
          <span className="day-panel__lunar-sep">·</span>
          <span>{meta.ganzhiLabel}</span>
        </div>
        {(meta.holidayBadge || meta.solarTerm || meta.festivals.length > 0) && (
          <div className="day-panel__tags">
            {meta.holidayBadge && (
              <span
                className={`cal-badge ${
                  meta.holidayBadge === '休' ? 'cal-badge--rest' : 'cal-badge--work'
                }`}
              >
                {meta.holidayBadge}
                {meta.holidayName ? ` ${meta.holidayName}` : ''}
              </span>
            )}
            {meta.solarTerm && <span className="day-tag day-tag--term">{meta.solarTerm}</span>}
            {meta.festivals
              .filter((name) => name !== meta.holidayName)
              .map((name) => (
                <span key={name} className="day-tag day-tag--festival">
                  {name}
                </span>
              ))}
          </div>
        )}
      </header>

      <div className="day-panel__body">
        {hits.length > 0 && (
          <section className="day-section" aria-label="当日倒数日">
            <div className="day-hits">
              {hits.map(({ item, meta: cdMeta, anniversary }) => (
                <button
                  key={item.id}
                  type="button"
                  className="day-hit"
                  style={{ borderLeftColor: item.color || 'var(--accent-primary)' }}
                  onClick={handleOpenCountdown}
                  title="查看倒数日"
                >
                  <span className="day-hit__emoji">{item.emoji || '📌'}</span>
                  <span className="day-hit__body">
                    <span className="day-hit__title">{item.title}</span>
                    <span className="day-hit__meta">
                      {anniversary !== null && (
                        <span className="day-hit__anniv">第 {anniversary} 周年</span>
                      )}
                      <span>{cdMeta.label}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="day-section" aria-label="当日标记">
          <div className="day-section__head">
            <h3 className="day-section__title">
              当日标记
              <span className="day-section__count">（{marks.length}）</span>
            </h3>
            <span className="day-section__spacer" />
            {!formOpen && (
              <button type="button" className="day-mini-btn" onClick={openCreate} title="添加标记">
                <Plus size={12} />
                添加
              </button>
            )}
          </div>

          {formOpen && (
            <form className="mark-form" onSubmit={handleSubmit}>
              <input
                className="input mark-form__input"
                type="text"
                value={title}
                maxLength={40}
                placeholder="短标题，例如：晨跑 5 公里（必填）"
                aria-label="标记标题"
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                className="mark-form__textarea"
                value={note}
                maxLength={200}
                placeholder="备注（可选，最多 200 字）"
                aria-label="标记备注"
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="mark-form__row">
                <span className="mark-form__label">颜色</span>
                <div className="color-dots" role="radiogroup" aria-label="标记颜色">
                  {MARK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`color-dot${color === c.hex ? ' is-active' : ''}`}
                      style={{ backgroundColor: c.hex }}
                      title={c.label}
                      aria-label={c.label}
                      aria-pressed={color === c.hex}
                      onClick={() => setColor(c.hex)}
                    />
                  ))}
                </div>
              </div>
              <div className="mark-form__row">
                <span className="mark-form__label">Emoji</span>
                <div className="emoji-row">
                  {QUICK_EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={`emoji-btn${emoji === e ? ' is-active' : ''}`}
                      title={`选择 ${e}`}
                      aria-pressed={emoji === e}
                      onClick={() => setEmoji(emoji === e ? '' : e)}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mark-form__row">
                <input
                  className="mark-form__emoji-input"
                  type="text"
                  value={emoji}
                  maxLength={8}
                  placeholder="或直接输入/粘贴自定义 Emoji"
                  aria-label="自定义 Emoji"
                  onChange={(e) => setEmoji(e.target.value)}
                />
                {emoji && (
                  <button
                    type="button"
                    className="mark-form__clear"
                    title="清除 Emoji"
                    aria-label="清除 Emoji"
                    onClick={() => setEmoji('')}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="mark-form__actions">
                <button type="button" className="btn btn-sm btn-ghost" onClick={closeForm}>
                  取消
                </button>
                <button type="submit" className="btn btn-sm btn-primary">
                  {editingId ? '保存修改' : '保存标记'}
                </button>
              </div>
            </form>
          )}

          {marks.length === 0 ? (
            <p className="day-empty">这一天还没有标记，点「添加」随手记下一件小事吧。</p>
          ) : (
            <ul className="mark-list">
              {marks.map((mark) => (
                <li key={mark.id} className="mark-item">
                  <span className="mark-item__lead">
                    {mark.emoji ? (
                      <span className="mark-item__emoji">{mark.emoji}</span>
                    ) : (
                      <i
                        className="mark-item__dot"
                        style={{ backgroundColor: mark.color || 'var(--accent-primary)' }}
                      />
                    )}
                  </span>
                  <div className="mark-item__body">
                    <span className="mark-item__title">{mark.title}</span>
                    {mark.note && (
                      <span className="mark-item__note" title={mark.note}>
                        {mark.note}
                      </span>
                    )}
                  </div>
                  <div className="mark-item__actions">
                    <button
                      type="button"
                      className="mark-item__btn"
                      title="编辑标记"
                      aria-label="编辑标记"
                      onClick={() => openEdit(mark)}
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      className="mark-item__btn mark-item__btn--danger"
                      title="删除标记"
                      aria-label="删除标记"
                      onClick={() => handleDeleteMark(mark)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="day-section" aria-label="当日专注记录">
          <div className="day-section__head">
            <h3 className="day-section__title">番茄专注</h3>
            <span className="day-section__pill">
              {records.length} 次 · {totalFocusMin}m
            </span>
            <span className="day-section__spacer" />
            <button
              type="button"
              className="day-mini-btn day-mini-btn--accent"
              onClick={handleStartPomodoro}
              title="前往番茄钟并开始专注"
            >
              <Timer size={12} />
              开启番茄
            </button>
          </div>
          {records.length === 0 ? (
            <p className="day-empty">这一天还没有专注记录，去开启一轮番茄吧。</p>
          ) : (
            <ul className="pomo-record-list">
              {records.map((rec) => (
                <li key={rec.id} className="pomo-record">
                  <span className="pomo-record__time">{formatTimeClock(rec.completedAt)}</span>
                  <span className="pomo-record__tag">{rec.tag}</span>
                  <span className="pomo-record__dur">{rec.durationMin} 分钟</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  )
}
