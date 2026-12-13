import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useSettings } from '@/app/providers/SettingsProvider'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { relative, timeOf } from '@/utils/format'
import { KIND_LABEL, dismiss, snooze, useUpcoming } from './api'

export default function RemindersSlide({ onInteract }: SlideProps) {
  const res = useUpcoming()
  const h24 = useSettings().settings.preferences.clock_24h
  const [busy, setBusy] = useState<number | null>(null)
  const act = async (id: number, fn: () => Promise<void>) => {
    onInteract()
    setBusy(id)
    try {
      await fn()
      await res.refresh()
    } finally {
      setBusy(null)
    }
  }
  return (
    <SlideFrame label="Reminders" stale={res.stale && !!res.data}>
      <StateView
        resource={res}
        isEmpty={(d) => !d.upcoming.length && !d.pending.length}
        empty={
          <div className="flex h-full flex-col justify-end gap-2 pb-4">
            <p className="text-3xl font-light">Nothing due.</p>
            <Link to="/settings#reminders" className="label underline-offset-4 hover:underline">
              Set up reminders
            </Link>
          </div>
        }
      >
        {(d) => (
          <div className="flex h-full flex-col gap-5">
            {d.pending.length > 0 && (
              <section>
                <h3 className="label mb-2 text-accent-2">Needs attention</h3>
                <ul>
                  {d.pending.slice(0, 3).map((e) => (
                    <li key={e.id} className="flex items-center gap-3 border-b rule py-2">
                      <div className="flex-1">
                        <p className="text-xl font-light">{e.title}</p>
                        <p className="label">
                          {KIND_LABEL[e.kind]} · {relative(e.fired_at)}
                        </p>
                      </div>
                      <button className="btn h-9 min-h-0 px-3" disabled={busy === e.id} onClick={() => act(e.id, () => snooze(e.id))}>
                        Snooze 10m
                      </button>
                      <button className="btn h-9 min-h-0 px-3" disabled={busy === e.id} onClick={() => act(e.id, () => dismiss(e.id))}>
                        Dismiss
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="min-h-0 flex-1 overflow-hidden">
              <h3 className="label mb-2">Next 24 hours</h3>
              {d.upcoming.length === 0 && <p className="text-sm text-muted">No scheduled reminders.</p>}
              <ol>
                {d.upcoming.map((r) => (
                  <li key={r.id} className="grid grid-cols-[4.5rem_1fr_auto] items-baseline gap-3 border-b rule py-2">
                    <span className="font-mono text-sm">{timeOf(r.next_fire_at!, h24)}</span>
                    <span className="truncate">{r.title}</span>
                    <span className="label">{KIND_LABEL[r.kind]}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </StateView>
    </SlideFrame>
  )
}
