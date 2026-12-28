import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { MARK_COLORS } from '../../services/db'
import { computeCountdownMeta, getTodayKey } from '../../utils/date'
import type { CountdownDay, CountdownMeta } from '../../types/riji'
import './CountdownHub.css'

const COUNTDOWN_EMOJIS = ['🎂', '🎉', '💕', '💍', '✈️', '🎓', '🏖️', '🎯', '🏮', '📚']

interface SortedCountdown {
  item: CountdownDay
  meta: CountdownMeta
}

export default function LongCountdownPanel() {
  const { countdowns, addOrUpdateCountdown, removeCountdown, togglePinCountdown, pushToast } = useApp()

  const todayKey = getTodayKey()

  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<CountdownDay | null>(null)
  const [title, setTitle] = useState('')
  const [targetDate, setTargetDate] = useState<string>(() => todayKey)
  const [emoji, setEmoji] = useState('')
  const [color, setColor] = useState<string>(MARK_COLORS[0].hex)
  const [repeatYearly, setRepeatYearly] = useState(false)
  const [pinned, setPinned] = useState(false)

  const sorted = useMemo<SortedCountdown[]>(() => {
    return countdowns
      .map((item) => ({ item, meta: computeCountdownMeta(item, todayKey) }))
      .sort((a, b) => {
        if (a.item.pinned !== b.item.pinned) return a.item.pinned ? -1 : 1
        const aExpired = a.meta.daysLeft < 0
        const bExpired = b.meta.daysLeft < 0
        if (aExpired !== bExpired) return aExpired ? 1 : -1
        if (!aExpired) return a.meta.daysLeft - b.meta.daysLeft
        return Math.abs(a.meta.daysLeft) - Math.abs(b.meta.daysLeft)
      })
  }, [countdowns, todayKey])

  const resetForm = () => {
    setEditingItem(null)
    setTitle('')
    setTargetDate(todayKey)
    setEmoji('')
    setColor(MARK_COLORS[0].hex)
    setRepeatYearly(false)
    setPinned(false)
  }

  const closeForm = () => {
    setFormOpen(false)
    resetForm()
  }

  const openCreate = () => {
    resetForm()
    setFormOpen(true)
  }

  const openEdit = (item: CountdownDay) => {
    setEditingItem(item)
    setTitle(item.title)
    setTargetDate(item.targetDate)
    setEmoji(item.emoji || '')
    setColor(item.color || MARK_COLORS[0].hex)
    setRepeatYearly(item.repeatYearly)
    setPinned(item.pinned)
    setFormOpen(true)
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      pushToast('请先填写倒数日标题', 'warning')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      pushToast('请选择有效的目标日期', 'warning')
      return
    }
    addOrUpdateCountdown({
      ...(editingItem
        ? { id: editingItem.id, createdAt: editingItem.createdAt }
        : {}),
      title: cleanTitle,
      targetDate,
      emoji: emoji.trim() || undefined,
      color,
      repeatYearly,
      pinned
    })
    pushToast(editingItem ? '已更新倒数日' : '已新建倒数日', 'success')
    closeForm()
  }

  const handleDelete = (item: CountdownDay) => {
    removeCountdown(item.id)
    if (editingItem?.id === item.id) closeForm()
    pushToast(`已删除倒数日：${item.title}`, 'info')
  }

  const handleTogglePin = (item: CountdownDay) => {
    togglePinCountdown(item.id)
    pushToast(item.pinned ? `已取消置顶：${item.title}` : `已置顶：${item.title}`, 'info')
  }

  return (
    <section className="hub-panel long-panel" aria-label="长时倒数日">
      <div className="long-toolbar">
        <div className="long-toolbar__text">
          <h2 className="long-toolbar__title">长时倒数日</h2>
          <span className="long-toolbar__desc">生日、纪念日与重要节点，每年循环自动推算下一次</span>
        </div>
        <button
          type="button"
          className={`btn btn-sm ${formOpen ? 'btn-ghost' : 'btn-primary'}`}
          onClick={formOpen ? closeForm : openCreate}
        >
          {formOpen ? <X size={13} /> : <Plus size={13} />}
          {formOpen ? '收起表单' : '新建倒数日'}
        </button>
      </div>

      {formOpen && (
        <form className="cd-form" onSubmit={handleSubmit}>
          <div className="cd-form__grid">
            <label className="cd-field">
              <span className="cd-field__label">标题</span>
              <input
                className="input cd-form__input"
                type="text"
                value={title}
                maxLength={32}
                placeholder="例如：妈妈的生日 / 项目上线（必填）"
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="cd-field">
              <span className="cd-field__label">目标日期</span>
              <input
                className="input cd-form__input"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </label>
          </div>

          <div className="cd-form__row">
            <span className="cd-field__label">Emoji</span>
            <div className="cd-emoji-row">
              {COUNTDOWN_EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  className={`cd-emoji-btn${emoji === e ? ' is-active' : ''}`}
                  title={`选择 ${e}`}
                  aria-pressed={emoji === e}
                  onClick={() => setEmoji(emoji === e ? '' : e)}
                >
                  {e}
                </button>
              ))}
              <input
                className="cd-form__emoji-input"
                type="text"
                value={emoji}
                maxLength={8}
                placeholder="自定义 Emoji"
                aria-label="自定义 Emoji"
                onChange={(e) => setEmoji(e.target.value)}
              />
            </div>
          </div>

          <div className="cd-form__row">
            <span className="cd-field__label">主题色</span>
            <div className="cd-colors" role="radiogroup" aria-label="倒数日主题色">
              {MARK_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`cd-color${color === c.hex ? ' is-active' : ''}`}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                  aria-label={c.label}
                  aria-pressed={color === c.hex}
                  onClick={() => setColor(c.hex)}
                />
              ))}
            </div>
          </div>

          <div className="cd-form__switches">
            <label className="cd-check">
              <input
                type="checkbox"
                checked={repeatYearly}
                onChange={(e) => setRepeatYearly(e.target.checked)}
              />
              <span className="cd-check__text">
                每年循环
                <small>生日 / 纪念日每年重复</small>
              </span>
            </label>
            <label className="cd-check">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              <span className="cd-check__text">
                置顶显示
                <small>在列表与顶栏优先展示</small>
              </span>
            </label>
          </div>

          <div className="cd-form__actions">
            <button type="button" className="btn btn-sm btn-ghost" onClick={closeForm}>
              取消
            </button>
            <button type="submit" className="btn btn-sm btn-primary">
              {editingItem ? '保存修改' : '保存倒数日'}
            </button>
          </div>
        </form>
      )}

      {sorted.length === 0 ? (
        <div className="hub-empty">
          <span className="hub-empty__emoji" aria-hidden="true">
            📅
          </span>
          <p className="hub-empty__title">还没有倒数日</p>
          <p className="hub-empty__desc">
            点击「新建倒数日」记下生日、纪念日或重要节点；开启每年循环后自动推算下一次日期，命中的日子会在日历上亮起小旗标。
          </p>
        </div>
      ) : (
        <div className="cd-grid">
          {sorted.map(({ item, meta }) => {
            const daysAbs = Math.abs(meta.daysLeft)
            const countText =
              meta.status === 'today'
                ? '就是今天'
                : meta.status === 'past'
                  ? `已过去 ${daysAbs} 天`
                  : `还有 ${meta.daysLeft} 天`

            return (
              <article
                key={item.id}
                className={`cd-card${item.pinned ? ' is-pinned' : ''}${
                  meta.status === 'past' ? ' is-past' : ''
                }${meta.status === 'today' ? ' is-today' : ''}`}
                style={{ borderLeftColor: item.color || 'var(--accent-primary)' }}
              >
                <div className="cd-card__main">
                  <div className="cd-card__info">
                    <div className="cd-card__title-row">
                      <span className="cd-card__emoji" aria-hidden="true">
                        {item.emoji || '📅'}
                      </span>
                      <h3 className="cd-card__title" title={item.title}>
                        {item.title}
                      </h3>
                      {item.pinned && <span className="cd-card__pin-tag">置顶</span>}
                    </div>
                    <div className="cd-card__meta">
                      {item.repeatYearly ? (
                        <>
                          <span>下次 {meta.effectiveDate}</span>
                          {meta.anniversaryYear !== null && meta.anniversaryYear > 0 && (
                            <span className="cd-card__anniv">第 {meta.anniversaryYear} 周年</span>
                          )}
                          <span className="cd-card__repeat">每年循环</span>
                        </>
                      ) : (
                        <span>目标 {item.targetDate}</span>
                      )}
                    </div>
                  </div>

                  <div
                    className={`cd-card__count is-${meta.status}`}
                    aria-label={countText}
                    title={countText}
                  >
                    {meta.status === 'today' ? (
                      <span className="cd-card__count-main">今天</span>
                    ) : (
                      <>
                        <span className="cd-card__count-prefix">
                          {meta.status === 'past' ? '已过去' : '还有'}
                        </span>
                        <span className="cd-card__count-main">
                          {daysAbs}
                          <em>天</em>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="cd-card__foot">
                  <button
                    type="button"
                    className={`cd-card__pin-btn${item.pinned ? ' is-active' : ''}`}
                    title={item.pinned ? '取消置顶' : '置顶'}
                    aria-label={item.pinned ? `取消置顶 ${item.title}` : `置顶 ${item.title}`}
                    aria-pressed={item.pinned}
                    onClick={() => handleTogglePin(item)}
                  >
                    <Star size={13} fill={item.pinned ? 'currentColor' : 'none'} />
                    {item.pinned ? '已置顶' : '置顶'}
                  </button>
                  <span className="cd-card__spacer" />
                  <button
                    type="button"
                    className="cd-card__icon-btn"
                    title="编辑"
                    aria-label={`编辑 ${item.title}`}
                    onClick={() => openEdit(item)}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="cd-card__icon-btn cd-card__icon-btn--danger"
                    title="删除"
                    aria-label={`删除 ${item.title}`}
                    onClick={() => handleDelete(item)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
