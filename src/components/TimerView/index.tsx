import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Pause, PictureInPicture2, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { formatDurationMs } from '../../utils/date'

const PRESETS: ReadonlyArray<{ min: number; label: string }> = [
  { min: 3, label: '3m' },
  { min: 5, label: '5m' },
  { min: 15, label: '15m' },
  { min: 30, label: '30m' }
]

const FIELD_LABEL = 'text-[11px] font-medium tracking-[0.02em] text-muted'
const INPUT_BASE =
  'h-10 w-full rounded-xl border border-transparent bg-[#F6F7F9] px-3.5 text-[13px] text-ink transition-colors placeholder:text-faint hover:bg-[#EFF1F4] focus:border-[#4772FA] focus:bg-white focus:outline-none dark:bg-white/[0.05] dark:hover:bg-white/[0.07] dark:focus:bg-white/[0.07]'
const ICON_BTN =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-full border-none bg-transparent p-0 text-muted transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.08]'

export default function TimerView() {
  const {
    shortTimers,
    addShortTimer,
    toggleShortTimer,
    resetShortTimer,
    removeShortTimer,
    openFloatFor,
    pushToast
  } = useApp()

  const [customOpen, setCustomOpen] = useState(false)
  const [minutes, setMinutes] = useState('')
  const [seconds, setSeconds] = useState('')
  const [title, setTitle] = useState('')

  useEffect(() => {
    if (!customOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCustomOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [customOpen])

  const startPreset = (min: number) => {
    const item = addShortTimer({
      durationSec: min * 60,
      title: `${min} 分钟倒计时`,
      autoStart: true
    })
    pushToast(`已启动倒计时：${item.title}`, 'success')
  }

  const closeCustom = () => {
    setCustomOpen(false)
    setMinutes('')
    setSeconds('')
    setTitle('')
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
    closeCustom()
  }

  const handleRemove = (id: string, name: string) => {
    removeShortTimer(id)
    pushToast(`已删除倒计时：${name}`, 'info')
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#FAFAFB] dark:bg-[#13161B]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-7">
        <h1 className="m-0 shrink-0 text-[17px] font-semibold tracking-[0.01em] whitespace-nowrap text-ink">
          短时倒计时
        </h1>

        <div className="inline-flex min-w-0 items-center gap-1.5" aria-label="快捷预设">
          {PRESETS.map((preset) => (
            <button
              key={preset.min}
              type="button"
              className="inline-flex h-7 min-w-[46px] items-center justify-center rounded-full border border-black/[0.05] bg-white px-3 font-mono text-[11.5px] font-semibold text-ink tabular-nums shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4772FA] hover:text-[#4772FA] active:scale-95 dark:border-white/[0.08] dark:bg-white/[0.06] dark:hover:border-[#4772FA]"
              title={`一键开始 ${preset.min} 分钟倒计时`}
              onClick={() => startPreset(preset.min)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border-none bg-transparent p-0 text-[#4772FA] transition-colors hover:bg-[#4772FA]/10"
          title="自定义倒计时"
          aria-label="自定义倒计时"
          onClick={() => setCustomOpen(true)}
        >
          <Plus size={19} strokeWidth={2} />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-7">
        {shortTimers.length === 0 ? (
          <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 text-center">
            <svg width="112" height="84" viewBox="0 0 112 84" fill="none" aria-hidden="true">
              <rect
                x="12"
                y="14"
                width="88"
                height="58"
                rx="18"
                className="fill-white dark:fill-white/[0.05]"
              />
              <circle cx="40" cy="43" r="16" className="fill-[#4772FA]/12" />
              <circle cx="40" cy="43" r="16" className="stroke-[#4772FA]" strokeWidth="2.4" />
              <path
                d="M40 34v9l6 4"
                className="stroke-[#4772FA]"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="66" y="30" width="22" height="6" rx="3" className="fill-[#DCE3F8] dark:fill-white/[0.12]" />
              <rect x="66" y="42" width="16" height="6" rx="3" className="fill-[#E9EDF9] dark:fill-white/[0.08]" />
              <circle cx="86" cy="60" r="10" className="fill-[#1F9D6D]" />
              <path
                d="M82 60l3 3 5-6"
                className="stroke-white"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <p className="m-0 text-[14px] font-semibold text-ink">还没有倒计时</p>
            <p className="m-0 max-w-[340px] text-[12px] leading-[1.7] text-muted">
              选择上方 3m / 5m / 15m / 30m 快捷预设一键启动，或点击右上角 + 自定义分钟与秒数，支持多个倒计时并行。
            </p>
            <div className="mt-1 inline-flex items-center gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.min}
                  type="button"
                  className="inline-flex h-8 min-w-[50px] items-center justify-center rounded-full border-none bg-white px-3 font-mono text-[12px] font-semibold text-[#4772FA] tabular-nums shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:bg-[#4772FA] hover:text-white dark:bg-white/[0.06] dark:hover:bg-[#4772FA]"
                  onClick={() => startPreset(preset.min)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {shortTimers.map((timer) => {
              const running = timer.status === 'running'
              const completed = timer.status === 'completed'
              const ratio =
                timer.durationMs > 0
                  ? Math.min(1, Math.max(0, timer.remainingMs / timer.durationMs))
                  : 0
              const percent = Math.round(ratio * 100)
              const statusLabel = completed ? '时间到' : running ? '运行中' : '已暂停'
              const statusTone = completed
                ? 'bg-rest-soft text-rest'
                : running
                  ? 'bg-[#4772FA]/10 text-[#4772FA]'
                  : 'bg-[#EEF0F3] text-muted dark:bg-white/[0.07]'

              return (
                <article
                  key={timer.id}
                  className={`flex animate-card-in flex-col gap-3 rounded-2xl bg-white px-6 pt-4 pb-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-16px_rgba(15,23,42,0.16)] dark:bg-[#1D2129] dark:shadow-black/25 ${
                    completed ? 'ring-1 ring-rest/40' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <h3
                      className="m-0 min-w-0 truncate text-[13px] font-semibold tracking-[0.01em] text-ink"
                      title={timer.title}
                    >
                      {timer.title}
                    </h3>
                    <span
                      className={`inline-flex h-[20px] shrink-0 items-center rounded-full px-2 text-[10.5px] font-medium whitespace-nowrap ${statusTone}`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div
                    className={`py-1 text-center font-mono text-[40px] leading-none font-semibold tracking-[-0.02em] tabular-nums ${
                      completed ? 'text-rest' : 'text-[#4772FA]'
                    }`}
                  >
                    {formatDurationMs(timer.remainingMs)}
                  </div>

                  <div>
                    <div
                      className="h-1 w-full overflow-hidden rounded-full bg-[#EEF0F4] dark:bg-white/[0.08]"
                      role="progressbar"
                      aria-label={`${timer.title} 剩余进度`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                    >
                      <span
                        className={`block h-full rounded-full transition-[width] duration-300 ${
                          completed ? 'bg-rest' : 'bg-[#4772FA]'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-faint tabular-nums">
                      <span>总时长 {formatDurationMs(timer.durationMs)}</span>
                      <span>{percent}%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border-none px-4 text-[12px] font-medium whitespace-nowrap transition-colors ${
                        completed
                          ? 'bg-rest text-white hover:brightness-95'
                          : running
                            ? 'bg-[#4772FA]/10 text-[#4772FA] hover:bg-[#4772FA]/15'
                            : 'bg-[#4772FA] text-white hover:bg-[#3A63E8]'
                      }`}
                      title={completed ? '再来一次' : running ? '暂停' : '继续'}
                      onClick={() => toggleShortTimer(timer.id)}
                    >
                      {completed ? (
                        <RotateCcw size={13} />
                      ) : running ? (
                        <Pause size={13} fill="currentColor" />
                      ) : (
                        <Play size={13} fill="currentColor" />
                      )}
                      {completed ? '再来一次' : running ? '暂停' : '继续'}
                    </button>
                    <button
                      type="button"
                      className={ICON_BTN}
                      title="重置"
                      aria-label={`重置 ${timer.title}`}
                      onClick={() => resetShortTimer(timer.id)}
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      className={ICON_BTN}
                      title="迷你悬浮"
                      aria-label={`将 ${timer.title} 迷你悬浮`}
                      onClick={() => openFloatFor(timer.id)}
                    >
                      <PictureInPicture2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border-none bg-transparent p-0 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      title="删除"
                      aria-label={`删除 ${timer.title}`}
                      onClick={() => handleRemove(timer.id, timer.title)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {customOpen && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-[#0A0E16]/35 p-5 backdrop-blur-[2px] dark:bg-black/60"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCustom()
          }}
        >
          <div
            className="w-[min(400px,100%)] animate-modal-in rounded-2xl border border-black/[0.05] bg-white p-6 shadow-2xl dark:border-white/[0.08] dark:bg-[#1D2129]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timer-modal-title"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="timer-modal-title"
                className="m-0 text-[15px] font-semibold tracking-[0.01em] text-ink"
              >
                自定义倒计时
              </h2>
              <button
                type="button"
                className="inline-flex size-8 items-center justify-center rounded-full border-none bg-transparent p-0 text-faint transition-colors hover:bg-black/[0.05] hover:text-ink dark:hover:bg-white/[0.08]"
                aria-label="关闭"
                title="关闭"
                onClick={closeCustom}
              >
                <X size={17} strokeWidth={1.9} />
              </button>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className={FIELD_LABEL}>分钟</span>
                  <input
                    className={`${INPUT_BASE} text-right font-mono tabular-nums`}
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={minutes}
                    placeholder="5"
                    autoFocus
                    onChange={(e) => setMinutes(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={FIELD_LABEL}>秒</span>
                  <input
                    className={`${INPUT_BASE} text-right font-mono tabular-nums`}
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={seconds}
                    placeholder="0"
                    onChange={(e) => setSeconds(e.target.value)}
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL}>任务名称（可选）</span>
                <input
                  className={INPUT_BASE}
                  type="text"
                  value={title}
                  maxLength={24}
                  placeholder="例如：开会 / 泡茶"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              <div className="mt-1.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-full border-none bg-[#F1F3F6] px-5 text-[12.5px] font-medium text-ink transition-colors hover:bg-[#E7EAF0] dark:bg-white/[0.07] dark:hover:bg-white/[0.11]"
                  onClick={closeCustom}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border-none bg-[#4772FA] px-6 text-[12.5px] font-medium text-white shadow-sm transition-colors hover:bg-[#3A63E8]"
                >
                  <Play size={13} fill="currentColor" />
                  开始倒计时
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
