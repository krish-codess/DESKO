import { useState } from 'react'
import { useSettings } from '@/app/providers/SettingsProvider'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { relative, timeOf } from '@/utils/format'
import { setCompleted, useTodayTasks } from './api'
import type { Task } from './types'

const PRIORITY = { 1: 'bg-accent-2', 2: 'bg-muted', 3: 'bg-line' } as const

export default function TasksSlide({ onInteract, density }: SlideProps) {
  const res = useTodayTasks()
  const [busy, setBusy] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const toggle = async (t: Task) => {
    onInteract()
    setBusy(t.id)
    setErr('')
    try {
      await setCompleted(t.id, !t.completed_at)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(null)
    }
  }
  return (
    <SlideFrame
      label="Tasks"
      stale={res.stale && !!res.data}
      meta={res.data && <span className="font-mono">{res.data.completed_today} done · {res.data.pending} open</span>}
    >
      <StateView
        resource={res}
        isEmpty={(d) => d.tasks.length === 0}
        empty={
          <div className="flex h-full flex-col justify-end pb-4">
            <p className="text-3xl font-light">A clear list.</p>
            <p className="mt-2 text-sm text-muted">Use capture (＋) to add tasks or plan your day.</p>
          </div>
        }
      >
        {(d) => {
          const open = d.tasks.filter((t) => !t.completed_at)
          const done = d.tasks.filter((t) => t.completed_at)
          const lead = open[0]
          return (
            <div className="flex h-full flex-col">
              {lead ? (
                <div className="mb-5">
                  <p className="label">{d.overdue ? <span className="text-danger">{d.overdue} overdue</span> : 'Priority'}</p>
                  <p className="mt-2 text-3xl font-light leading-tight tracking-tight sm:text-5xl">{lead.title}</p>
                </div>
              ) : (
                <p className="mb-5 text-3xl font-light text-green">Everything's done.</p>
              )}
              {err && <p className="mb-2 text-sm text-danger">{err}</p>}
              <ul className="min-h-0 flex-1 overflow-y-auto border-t rule">
                {[...open, ...done].slice(0, density === 'dense' ? 14 : 8).map((t) => (
                  <TaskRow key={t.id} t={t} busy={busy === t.id} onToggle={() => toggle(t)} />
                ))}
              </ul>
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}

function TaskRow({ t, busy, onToggle }: { t: Task; busy: boolean; onToggle: () => void }) {
  const h24 = useSettings().settings.preferences.clock_24h
  const done = !!t.completed_at
  return (
    <li className="flex items-center gap-3 border-b rule">
      <button
        role="checkbox"
        aria-checked={done}
        aria-label={`${done ? 'Reopen' : 'Complete'} ${t.title}`}
        disabled={busy}
        onClick={onToggle}
        className="grid h-11 w-11 shrink-0 place-items-center"
      >
        <span className={`grid h-5 w-5 place-items-center rounded-full border ${done ? 'border-green bg-green text-bg' : 'border-muted'}`}>
          {done && '✓'}
        </span>
      </button>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY[t.priority]}`} aria-label={`priority ${t.priority}`} />
      <span className={`flex-1 truncate py-2.5 ${done ? 'text-muted line-through' : ''}`}>{t.title}</span>
      <span className={`shrink-0 font-mono text-xs ${t.overdue ? 'text-danger' : 'text-muted'}`}>
        {t.scheduled_start ? timeOf(t.scheduled_start, h24) : t.due_at ? `due ${relative(t.due_at)}` : ''}
      </span>
    </li>
  )
}
