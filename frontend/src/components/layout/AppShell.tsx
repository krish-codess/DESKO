import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { QuickCapture } from '@/components/navigation/QuickCapture'
import { ConnectionStatus } from '@/components/navigation/ConnectionStatus'
import { ReminderToaster } from '@/components/layout/ReminderToaster'

const link = ({ isActive }: { isActive: boolean }) => `label px-2 py-2 transition-colors ${isActive ? 'text-fg' : 'hover:text-fg'}`

/** App mode: thin top bar + page. Desk mode (/desk) renders without this shell. */
export function AppShell() {
  const [capture, setCapture] = useState(false)
  const nav = useNavigate()
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-1 border-b rule px-4 pt-[env(safe-area-inset-top)] sm:px-8">
        <NavLink to="/" className="mr-3 py-3 font-mono text-sm font-medium tracking-[0.25em]">
          DESKOS
        </NavLink>
        <nav className="flex flex-1 items-center gap-1 overflow-x-auto" aria-label="Main">
          <NavLink to="/" end className={link}>
            Board
          </NavLink>
          <NavLink to="/plan" className={link}>
            Plan
          </NavLink>
          <NavLink to="/review" className={link}>
            Review
          </NavLink>
          <NavLink to="/settings" className={link}>
            Settings
          </NavLink>
        </nav>
        <ConnectionStatus />
        <button className="btn btn-ghost h-9 min-h-0 px-3" onClick={() => nav('/desk')} aria-label="Enter desk mode" title="Desk mode">
          ⛶
        </button>
        <button className="btn h-9 min-h-0 w-9 px-0 text-lg" onClick={() => setCapture(true)} aria-label="Quick capture">
          ＋
        </button>
      </header>
      <main className="min-h-0 flex-1">
        <Outlet />
      </main>
      <QuickCapture open={capture} onClose={() => setCapture(false)} />
      <ReminderToaster />
    </div>
  )
}
