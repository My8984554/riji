import { Hourglass, Timer } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import type { CountdownSubTab } from '../../types/riji'
import ShortTimerPanel from './ShortTimerPanel'
import LongCountdownPanel from './LongCountdownPanel'
import './CountdownHub.css'

const SUB_TABS: ReadonlyArray<{ id: CountdownSubTab; label: string; Icon: typeof Timer }> = [
  { id: 'short', label: '短时倒计时', Icon: Timer },
  { id: 'long', label: '长时倒数日', Icon: Hourglass }
]

export default function CountdownHubView() {
  const { countdownSubTab, setCountdownSubTab, shortTimers, countdowns } = useApp()

  const runningShortCount = shortTimers.filter((t) => t.status === 'running').length

  return (
    <div className="countdown-hub">
      <div className="hub-tabs" role="tablist" aria-label="倒计时模式">
        {SUB_TABS.map((tab) => {
          const active = countdownSubTab === tab.id
          const count = tab.id === 'short' ? runningShortCount : countdowns.length
          const Icon = tab.Icon
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`hub-tab${active ? ' is-active' : ''}`}
              onClick={() => setCountdownSubTab(tab.id)}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
              <span
                className={`hub-tab__badge${
                  tab.id === 'short' && runningShortCount > 0 ? ' is-running' : ''
                }`}
                title={tab.id === 'short' ? `${runningShortCount} 个倒计时运行中` : `共 ${count} 条倒数日`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {countdownSubTab === 'short' ? <ShortTimerPanel /> : <LongCountdownPanel />}
    </div>
  )
}
