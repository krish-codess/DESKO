import { useState } from 'react'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { SetupHint, StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { completeWorkout, undoWorkout, useWorkoutToday } from './api'

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export default function WorkoutSlide({ onInteract }: SlideProps) {
  const res = useWorkoutToday()
  const [busy, setBusy] = useState(false)
  const act = async (fn: () => Promise<void>) => {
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
    <SlideFrame label="Workout" stale={res.stale && !!res.data} meta={res.data && <span className="font-mono">{res.data.this_week} this week</span>}>
      <StateView resource={res}>
        {(w) => {
          if (!w.plan && !w.completed)
            return <SetupHint title="No workout planned today." body="Create a plan with exercises and the days you train." to="/settings#health" cta="Plan workouts" />
          const done = new Set(w.history.map((h) => h.day))
          const monday = new Date()
          monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
          return (
            <div className="flex h-full flex-col gap-5">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className={`label ${w.completed ? 'text-green' : ''}`}>{w.completed ? 'Completed' : `Today · ~${w.plan?.est_minutes ?? 0} min`}</p>
                  <p className="mt-2 text-4xl font-light tracking-tight sm:text-5xl">{w.plan?.name ?? 'Workout'}</p>
                </div>
                {w.completed ? (
                  <button className="btn" disabled={busy} onClick={() => act(() => undoWorkout(w.log_id!))}>
                    Undo
                  </button>
                ) : (
                  <button className="btn btn-primary" disabled={busy} onClick={() => act(() => completeWorkout(w.plan?.id ?? null))}>
                    Mark done
                  </button>
                )}
              </div>
              <ol className="min-h-0 flex-1 overflow-hidden border-t rule">
                {w.plan?.exercises.map((e, i) => (
                  <li key={i} className={`grid grid-cols-[1fr_auto] gap-3 border-b rule py-2.5 ${w.completed ? 'text-muted' : ''}`}>
                    <span>{e.name}</span>
                    <span className="font-mono text-sm text-muted">
                      {e.sets ? `${e.sets} × ${e.reps || '—'}` : e.minutes ? `${e.minutes} min` : e.reps}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="flex gap-2" aria-label="This week">
                {DAYS.map((d, i) => {
                  const day = new Date(monday)
                  day.setDate(monday.getDate() + i)
                  const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
                  const hit = done.has(iso)
                  return (
                    <span key={i} className={`grid h-8 w-8 place-items-center rounded-full border font-mono text-xs ${hit ? 'border-green bg-green text-bg' : 'border-line text-muted'}`} title={iso}>
                      {d}
                    </span>
                  )
                })}
              </div>
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}
