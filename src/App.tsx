import { useEffect, useState } from 'react'
import { CalendarDays, Hourglass, Timer } from 'lucide-react'
import { AppProvider, useApp } from './context/AppContext'
import { platform } from './platform/index'
import TopBar from './components/TopBar'
import CompactDetachBar from './components/CompactDetachBar'
import SettingsModal from './components/SettingsModal'
import type { MainTab } from './types/riji'

interface PlaceholderConfig {
  icon: typeof CalendarDays
  title: string
  desc: string
  stage: string
}

const PLACEHOLDERS: Record<MainTab, PlaceholderConfig> = {
  calendar: {
    icon: CalendarDays,
    title: '万年历 · 日期标记 · 专注热力图',
    desc: '月历矩阵、lunar-javascript 农历/节气/节假日、当日详情与专注热力图将在 Stage 2 接入。',
    stage: 'Stage 2'
  },
  pomodoro: {
    icon: Timer,
    title: '番茄钟',
    desc: '圆环进度、专注标签、阶段流转与当日专注时间轴将在 Stage 2 接入。',
    stage: 'Stage 2'
  },
  countdown: {
    icon: Hourglass,
    title: '倒计时 & 倒数日',
    desc: '短时多任务倒计时与长时倒数日双模式视图将在 Stage 2 接入。',
    stage: 'Stage 2'
  }
}

function isCompactViewport(): boolean {
  if (platform.window.getMode() !== 'detach') return false
  return window.innerWidth <= 420 || window.innerHeight <= 170
}

function PlaceholderView({ tab }: { tab: MainTab }) {
  const config = PLACEHOLDERS[tab]
  const Icon = config.icon
  return (
    <section className={`view-placeholder view-placeholder--${tab}`} aria-label={config.title}>
      <div className="view-placeholder__card">
        <span className="view-placeholder__icon">
          <Icon size={26} strokeWidth={1.7} />
        </span>
        <h1 className="view-placeholder__title">{config.title}</h1>
        <p className="view-placeholder__desc">{config.desc}</p>
        <span className="view-placeholder__badge">{config.stage} 即将接入 · 壳层已就绪</span>
      </div>
    </section>
  )
}

function AppShell() {
  const { activeTab, toasts, handlePluginEnter } = useApp()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [compact, setCompact] = useState<boolean>(() => isCompactViewport())

  useEffect(() => {
    const applyTheme = (isDark: boolean) => {
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
    }
    applyTheme(platform.theme.isDark())
    return platform.theme.onChange(applyTheme)
  }, [])

  useEffect(() => {
    return platform.lifecycle.onEnter((action) => handlePluginEnter(action))
  }, [handlePluginEnter])

  useEffect(() => {
    const update = () => setCompact(isCompactViewport())
    update()
    const unsubDetach = platform.window.onDetach(update)
    window.addEventListener('resize', update)
    return () => {
      unsubDetach()
      window.removeEventListener('resize', update)
    }
  }, [])

  if (compact) {
    return <CompactDetachBar />
  }

  return (
    <div className="app-shell">
      <TopBar onOpenSettings={() => setSettingsOpen(true)} />
      <main className="app-main">
        <PlaceholderView tab={activeTab} />
      </main>

      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast--${toast.type}`} role="status">
            {toast.message}
          </div>
        ))}
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  )
}
