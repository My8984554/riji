import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Zap
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { formatDurationMs } from '../../utils/date'
import './CountdownHub.css'

const PRESETS: ReadonlyArray<{ min: number; label: string }> = [
  { min: 3, label: '3m' },
  { min: 5, label: '5m' },
  { min: 15, label: '15m' },
  { min: 30, label: '30m' }
]

export default function ShortTimerPanel() {
  const { shortTimers, addShortTimer, toggleShortTimer, resetShortTimer, removeShortTimer, openFloatFor, pushToast } = useApp()

  const [minutes, setMinutes] = useState('')
  const [seconds, setSeconds] = useState('')
  const [title, setTitle] = useState('')

  const startPreset = (min: number) => {
    const item = addShortTimer({
      durationSec: min * 60,
      title: `${min} 分钟倒计时`,
      autoStart: true
    })
    pushToast(`已启动倒计时：${item.title}`, 'success')
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const minVal = Number(minutes || '0')
    const secVal = Number(seconds || '0')
    if (!Number.isFinite(minVal) || !Number.isFinite(secVal) || minVal < 0 || secVal < 0) {
      pushToast('请输入有效的分钟或秒数', 'warning')
      return
    }
    const totalSec = Math.round(minVal * 60 + secVal)
    if (totalSec <= 0) {
      pushToast('倒计时时长需大于 0 秒', 'warning')
      return
    }
    if (totalSec > 86400) {
      pushToast('单个倒计时最长 24 小时', 'warning')
      return
    }
    const cleanTitle = title.trim()
    const item = addShortTimer({
      durationSec: totalSec,
      title: cleanTitle || undefined,
      autoStart: true
    })
    pushToast(`已启动倒计时：${item.title}`, 'success')
    setMinutes('')
    setSeconds('')
    setTitle('')
  }

  const handleRemove = (id: string, name: string) => {
    removeShortTimer(id)
    pushToast(`已删除倒计时：${name}`, 'info')
  }

  return (
    <section className="hub-panel short-panel" aria-label="短时倒计时">
      <div className="short-presets">
        <span className="short-presets__label">
          <Zap size={12} />
          快捷开始
        </span>
        <div className="short-presets__list">
          {PRESETS.map((preset) => (
            <button
              key={preset.min}
              type="button"
              className="short-preset"
              title={`一键开始 ${preset.min} 分钟倒计时`}
              onClick={() => startPreset(preset.min)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <span className="short-presets__hint">支持多个倒计时同时运行</span>
      </div>

      <form className="short-custom" onSubmit={handleSubmit}>
        <span className="short-custom__label">
          <SlidersHorizontal size={12} />
          自定义
        </span>
        <div className="short-input-wrap">
          <input
            className="short-input short-input--num"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={minutes}
            placeholder="5"
            aria-label="分钟数"
            onChange={(e) => setMinutes(e.target.value)}
          />
          <span className="short-input__unit">分</span>
        </div>
        <div className="short-input-wrap">
          <input
            className="short-input short-input--num"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={seconds}
            placeholder="0"
            aria-label="秒数"
            onChange={(e) => setSeconds(e.target.value)}
          />
          <span className="short-input__unit">秒</span>
        </div>
        <input
          className="short-input short-input--title"
          type="text"
          value={title}
          maxLength={24}
          placeholder="任务名，如 开会 / 泡茶（回车开始）"
          aria-label="任务名称"
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="submit" className="btn btn-sm btn-primary short-custom__submit">
          <Play size={13} />
          开始倒计时
        </button>
      </form>

      {shortTimers.length === 0 ? (
        <div className="hub-empty">
          <span className="hub-empty__emoji" aria-hidden="true">
            ⏱️
          </span>
          <p className="hub-empty__title">还没有倒计时任务</p>
          <p className="hub-empty__desc">
            点上方 3m / 5m / 15m / 30m 快捷胶囊，或自定义分钟、秒数与任务名，支持多个倒计时并行。
          </p>
        </div>
      ) : (
        <div className="short-grid">
          {shortTimers.map((timer) => {
            const running = timer.status === 'running'
            const completed = timer.status === 'completed'
            const ratio =
              timer.durationMs > 0
                ? Math.min(1, Math.max(0, timer.remainingMs / timer.durationMs))
                : 0
            const percent = Math.round(ratio * 100)

            return (
              <article
                key={timer.id}
                className={`short-card${running ? ' is-running' : ''}${completed ? ' is-completed' : ''}`}
              >
                <div className="short-card__head">
                  <h3 className="short-card__title" title={timer.title}>
                    {timer.title}
                  </h3>
                  <span
                    className={`short-card__status is-${
                      completed ? 'completed' : running ? 'running' : 'paused'
                    }`}
                  >
                    {completed ? '时间到' : running ? '运行中' : '已暂停'}
                  </span>
                </div>

                <div className="short-card__time">{formatDurationMs(timer.remainingMs)}</div>

                <div
                  className="short-card__bar"
                  role="progressbar"
                  aria-label={`${timer.title} 剩余进度`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <span
                    className={`short-card__fill${
                      completed ? ' is-completed' : running ? ' is-running' : ''
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>

                <div className="short-card__foot">
                  <span className="short-card__dur">总时长 {formatDurationMs(timer.durationMs)}</span>
                  <div className="short-card__actions">
                    <button
                      type="button"
                      className={`short-card__btn${completed || running ? ' is-primary' : ''}`}
                      title={completed ? '再来一次' : running ? '暂停' : '继续'}
                      onClick={() => toggleShortTimer(timer.id)}
                    >
                      {completed ? (
                        <RotateCcw size={12} />
                      ) : running ? (
                        <Pause size={12} />
                      ) : (
                        <Play size={12} />
                      )}
                      {completed ? '再来一次' : running ? '暂停' : '继续'}
                    </button>
                    <button
                      type="button"
                      className="short-card__icon-btn"
                      title="重置"
                      aria-label={`重置 ${timer.title}`}
                      onClick={() => resetShortTimer(timer.id)}
                    >
                      <RotateCcw size={13} />
                    </button>
                    <button
                      type="button"
                      className="short-card__icon-btn"
                      title="迷你悬浮"
                      aria-label={`将 ${timer.title} 迷你悬浮`}
                      onClick={() => openFloatFor(timer.id)}
                    >
                      <PictureInPicture2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="short-card__icon-btn short-card__icon-btn--danger"
                      title="删除"
                      aria-label={`删除 ${timer.title}`}
                      onClick={() => handleRemove(timer.id, timer.title)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
