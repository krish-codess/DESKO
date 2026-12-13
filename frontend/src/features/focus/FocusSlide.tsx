import { useEffect, useState } from 'react'
import { Ring } from '@/components/shared/Meter'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import { useNow } from '@/hooks/useNow'
import { useTodayTasks } from '@/features/tasks/api'
import type { SlideProps } from '@/types/slide'
import { duration, pad } from '@/utils/format'
import { pauseFocus, remaining, resetFocus, resumeFocus, startFocus, useFocus } from './api'

export default function FocusSlide({ active, onInteract }: SlideProps) {
  const res = useFocus()
  const tasks = useTodayTasks()
  const now = useNow(active ? 1000 : 30_000)
  const [busy, setBusy] = useState(false)
  const [taskId, setTaskId] = useState<number | null>(null)
  const s = res.data
  const left = s ? remaining(s, res.updatedAt ?? Date.now(), now.getTime()) : 0

  // When the local countdown hits zero, ask the server (it settles the session).
  const { refresh } = res
  const finished = s?.state === 'running' && left === 0
  useEffect(() => {
    if (finished) void refresh()
  }, [finished, refresh])

  const run = async (fn: () => Promise<unknown>) => {
    onInteract()
    setBusy(true)
    try {
      await fn()
      await res.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <SlideFrame
      label="Focus"
      stale={res.stale && !!s}
      meta={s && <span className="font-mono">{s.completed_today} sessions · {duration(s.focus_seconds_today / 60)}</span>}
    >
      <StateView resource={res}>
        {(s) => {
          const total = s.state === 'idle' ? s.focus_minutes * 60 : s.planned_seconds
          const shown = s.state === 'idle' ? total : left
          const openTasks = tasks.data?.tasks.filter((t) => !t.completed_at) ?? []
          return (
            <div className="flex h-full flex-col items-center justify-between gap-4 sm:flex-row sm:items-end">
              <div className="flex flex-col items-center gap-3 sm:items-start">
                <p className="label">{s.state === 'idle' ? 'Ready' : s.kind === 'break' ? 'Break' : 'Focusing'}{s.state === 'paused' && ' · paused'}</p>
                <Ring value={total - shown} max={total} size={220} tone={s.kind === 'break' ? 'green' : 'accent'}>
                  <span className="font-mono text-5xl font-light tabular-nums" data-testid="focus-remaining">
                    {pad(Math.floor(shown / 60))}:{pad(shown % 60)}
                  </span>
                </Ring>
                {s.task_title && <p className="max-w-xs truncate text-center text-lg font-light">{s.task_title}</p>}
              </div>
              <div className="flex w-full max-w-xs flex-col gap-2">
                {s.state === 'idle' && (
                  <>
                    {openTasks.length > 0 && (
                      <select
                        aria-label="Focus task"
                        className="field mb-2 bg-bg"
                        value={taskId ?? ''}
                        onChange={(e) => setTaskId(e.target.value ? Number(e.target.value) : null)}
                      >
                        <option value="">No specific task</option>
                        {openTasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <button className="btn btn-primary" disabled={busy} onClick={() => run(() => startFocus('focus', taskId))}>
                      Start {s.focus_minutes} min focus
                    </button>
                    <button className="btn" disabled={busy} onClick={() => run(() => startFocus('break'))}>
                      {s.break_minutes} min break
                    </button>
                  </>
                )}
                {s.state === 'running' && (
                  <button className="btn btn-primary" disabled={busy} onClick={() => run(pauseFocus)}>
                    Pause
                  </button>
                )}
                {s.state === 'paused' && (
                  <button className="btn btn-primary" disabled={busy} onClick={() => run(resumeFocus)}>
                    Resume
                  </button>
                )}
                {s.state !== 'idle' && (
                  <button className="btn" disabled={busy} onClick={() => run(resetFocus)}>
                    Reset
                  </button>
                )}
              </div>
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}
