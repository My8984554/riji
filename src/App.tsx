import { useEffect, useState } from 'react'
import { AppProvider, useApp } from './context/AppContext'
import { platform } from './platform/index'
import SideRail from './components/SideRail'
import CompactDetachBar from './components/CompactDetachBar'
import SettingsModal from './components/SettingsModal'
import CalendarView from './components/CalendarView'
import PomodoroView from './components/PomodoroView'
import TimerView from './components/TimerView'
import CountdownView from './components/CountdownView'
import type { ToastType } from './types/riji'

// 首帧渲染前同步主题，避免深色系统下闪白
document.documentElement.dataset.theme = platform.theme.isDark() ? 'dark' : 'light'

const TOAST_STYLE: Record<ToastType, string> = {
  info: 'border-line bg-elevated text-ink',
  success: 'border-success/35 text-success',
  error: 'border-danger/40 text-danger',
  warning: 'border-warning-line text-warning'
}

function isCompactViewport(): boolean {
  if (platform.window.getMode() !== 'detach') return false
  return window.innerWidth <= 420 || window.innerHeight <= 170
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
    <div className="flex h-screen w-screen overflow-hidden bg-[#FFFFFF] text-ink dark:bg-[#161920]">
      <SideRail onOpenSettings={() => setSettingsOpen(true)} />

      <main className="h-full min-w-0 flex-1 overflow-hidden">
        {activeTab === 'calendar' && <CalendarView />}
        {activeTab === 'pomodoro' && <PomodoroView />}
        {activeTab === 'timer' && <TimerView />}
        {activeTab === 'countdown' && <CountdownView />}
      </main>

      <div
        className="pointer-events-none fixed bottom-[22px] left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`max-w-[min(420px,82vw)] animate-toast-in rounded-full border px-[15px] py-[9px] text-[12.5px] font-medium tabular-nums shadow-md dark:shadow-black/40 ${TOAST_STYLE[toast.type]}`}
            role="status"
          >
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
