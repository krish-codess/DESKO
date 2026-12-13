import { useSettings } from '@/app/providers/SettingsProvider'
import { StateView } from '@/components/shared/StateView'
import { useProgress, summarise } from '@/features/progress/api'
import type { CalendarEvent } from '@/features/agenda/types'
import { setCompleted } from '@/features/tasks/api'
import { useResource } from '@/hooks/useResource'
import { get, patch } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import { duration, ml, timeOf } from '@/utils/format'

interface Tomorrow {
  date: string
  events: CalendarEvent[]
  warnings: { message: string }[]
  workout: string | null
}

/** Evening review: what got done, what didn't, and a look at tomorrow. */
export default function Review() {
  const progress = useProgress()
  const tomorrow = useResource('tomorrow', () => get<Tomorrow>('/api/progress/tomorrow'), { topics: ['agenda'] })
  const h24 = useSettings().settings.preferences.clock_24h

  const moveToTomorrow = async (id: number) => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    d.setHours(9, 0, 0, 0)
    await patch(`/api/tasks/${id}`, { is_today: false, due_at: d.toISOString() })
    invalidate('tasks', 'progress')
  }

  return (
    <div className="mx-auto grid h-full max-w-5xl gap-10 overflow-y-auto px-6 py-8 md:grid-cols-2">
      <section>
        <p className="label">Today</p>
        <StateView resource={progress}>
          {(p) => (
            <>
              <h1 className="display mt-4 text-4xl">{summarise(p)}</h1>
              <dl className="mt-8 grid grid-cols-2 gap-6 font-mono text-sm">
                <div><dt className="label">Focus</dt><dd className="mt-1">{duration(p.focus_minutes)}</dd></div>
                <div><dt className="label">Workout</dt><dd className="mt-1">{p.workout.done ? 'Done' : p.workout.planned ? 'Missed' : 'Rest day'}</dd></div>
                <div><dt className="label">Water</dt><dd className="mt-1">{ml(p.water.ml)}{p.water.target_ml ? ` / ${ml(p.water.target_ml)}` : ''}</dd></div>
                <div><dt className="label">Protein</dt><dd className="mt-1">{Math.round(p.protein.g)} g{p.protein.target_g ? ` / ${p.protein.target_g}` : ''}</dd></div>
              </dl>
              <h2 className="label mt-10">Still open ({p.tasks.open})</h2>
              <ul className="mt-2">
                {p.tasks.incomplete.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 border-b rule py-2">
                    <span className="flex-1">{t.title}</span>
                    <button className="label hover:text-fg" onClick={() => setCompleted(t.id, true)}>done</button>
                    <button className="label hover:text-fg" onClick={() => moveToTomorrow(t.id)}>tomorrow</button>
                  </li>
                ))}
                {!p.tasks.incomplete.length && <li className="text-muted">Nothing left open.</li>}
              </ul>
            </>
          )}
        </StateView>
      </section>
      <section>
        <p className="label">Tomorrow</p>
        <StateView resource={tomorrow}>
          {(t) => (
            <>
              <h2 className="display mt-4 text-4xl">{new Date(t.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              {t.workout && <p className="mt-3 text-muted">Workout: {t.workout}</p>}
              {t.warnings.map((w) => <p key={w.message} className="mt-2 text-sm text-warn">{w.message}</p>)}
              <ol className="mt-6">
                {t.events.map((e) => (
                  <li key={e.id} className="grid grid-cols-[5rem_1fr] gap-3 border-b rule py-2">
                    <span className="font-mono text-sm text-muted">{e.all_day ? 'all day' : timeOf(e.start, h24)}</span>
                    <span>{e.title}</span>
                  </li>
                ))}
                {!t.events.length && <li className="text-muted">No events yet.</li>}
              </ol>
            </>
          )}
        </StateView>
      </section>
    </div>
  )
}
