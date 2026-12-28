import {
  CalendarDays,
  CalendarHeart,
  CheckSquare,
  Clock,
  PictureInPicture2,
  Settings,
  Target
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getMonthKey, getTodayKey } from '../utils/date'
import type { MainTab } from '../types/riji'

const LOGO_SRC = `${import.meta.env.BASE_URL}logo.png`

const NAV_ITEMS: ReadonlyArray<{ id: MainTab; label: string; Icon: typeof CalendarDays }> = [
  { id: 'todo', label: '待办', Icon: CheckSquare },
  { id: 'calendar', label: '万年历', Icon: CalendarDays },
  { id: 'pomodoro', label: '番茄专注', Icon: Target },
  { id: 'timer', label: '短时倒计时', Icon: Clock },
  { id: 'countdown', label: '倒数纪念日', Icon: CalendarHeart }
]

const ITEM_BASE =
  'group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] transition-all duration-150 active:scale-92'
const ITEM_ACTIVE = 'bg-accent text-white shadow-sm'
const ITEM_IDLE =
  'bg-transparent text-[#7C8492] hover:bg-black/[0.05] hover:text-ink dark:text-[#8B94A3] dark:hover:bg-white/[0.07]'

const TOOLTIP_CLASS =
  'pointer-events-none absolute top-1/2 left-[calc(100%+10px)] z-50 -translate-y-1/2 rounded-md bg-[#434852] px-2.5 py-1 text-[12px] leading-[1.5] whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100'

interface SideRailProps {
  onOpenSettings: () => void
}

export default function SideRail({ onOpenSettings }: SideRailProps) {
  const { activeTab, setActiveTab, pomodoro, shortTimers, openFloatFor, marksByMonth } = useApp()

  const todayKey = getTodayKey()
  const todayMarks = marksByMonth[getMonthKey(todayKey)]?.[todayKey] ?? []
  const hasPendingTodo = todayMarks.some((m) => m.done !== true)

  const pomodoroRunning = pomodoro.status === 'running'
  const anyTimerRunning = pomodoroRunning || shortTimers.some((t) => t.status === 'running')

  return (
    <nav
      className="relative z-30 flex h-full w-[54px] shrink-0 flex-col items-center justify-between border-r border-black/[0.06] bg-[#F5F6F8] py-3.5 select-none dark:border-white/[0.06] dark:bg-[#181B20]"
      aria-label="主导航"
    >
      <div className="flex shrink-0 items-center justify-center">
        <img
          className="block h-7 w-7 rounded-lg object-cover shadow-xs"
          src={LOGO_SRC}
          alt="日迹"
          draggable={false}
        />
      </div>

      <div className="flex flex-col items-center gap-2">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id
          const showTodoDot = id === 'todo' && hasPendingTodo
          const showPomodoroDot = id === 'pomodoro' && pomodoroRunning
          const showTimerDot = id === 'timer' && shortTimers.some((t) => t.status === 'running')
          const showDot = showTodoDot || showPomodoroDot || showTimerDot
          return (
            <button
              key={id}
              type="button"
              className={`${ITEM_BASE} ${active ? ITEM_ACTIVE : ITEM_IDLE}`}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={19} strokeWidth={1.9} />
              {showDot && (
                <span
                  className={`absolute -top-0.5 -right-0.5 size-2 rounded-full bg-accent ${
                    active
                      ? 'ring-2 ring-white/70'
                      : 'ring-2 ring-[#F5F6F8] dark:ring-[#181B20]'
                  } ${showPomodoroDot || showTimerDot ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                />
              )}
              <span className={TOOLTIP_CLASS} role="tooltip">
                {label}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          className={`${ITEM_BASE} ${
            anyTimerRunning
              ? 'bg-accent-soft text-accent hover:bg-accent-soft'
              : ITEM_IDLE
          }`}
          aria-label="迷你悬浮条"
          onClick={() => openFloatFor()}
        >
          <PictureInPicture2 size={18} strokeWidth={1.9} />
          {anyTimerRunning && (
            <span className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" aria-hidden="true" />
          )}
          <span className={TOOLTIP_CLASS} role="tooltip">
            迷你悬浮条
          </span>
        </button>
        <button
          type="button"
          className={`${ITEM_BASE} ${ITEM_IDLE}`}
          aria-label="设置与备份"
          onClick={onOpenSettings}
        >
          <Settings size={18} strokeWidth={1.9} />
          <span className={TOOLTIP_CLASS} role="tooltip">
            设置与备份
          </span>
        </button>
      </div>
    </nav>
  )
}
