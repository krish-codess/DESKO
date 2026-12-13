import { useEffect, useState } from 'react'
import { dismiss, snooze } from '@/features/reminders/api'
import { onLive, type LiveMessage } from '@/services/websocket/live'

type ReminderMsg = Extract<LiveMessage, { type: 'reminder' }>

function chime() {
  try {
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = 660
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 1)
  } catch {
    /* audio blocked until user gesture — silent is fine */
  }
}

/** Subtle in-app reminder banner for reminders delivered over the live socket. */
export function ReminderToaster() {
  const [items, setItems] = useState<ReminderMsg[]>([])
  useEffect(
    () =>
      onLive((m) => {
        if (m.type !== 'reminder') return
        setItems((xs) => [...xs.filter((x) => x.id !== m.id), m].slice(-3))
        if (m.sound) chime()
      }),
    [],
  )
  const drop = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id))
  if (!items.length) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" role="status" aria-live="polite">
      {items.map((r) => (
        <div key={r.id} className="pointer-events-auto flex w-full max-w-lg items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-lg">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-2" />
          <div className="min-w-0 flex-1">
            <p className="truncate">{r.title}</p>
            {r.body && <p className="truncate text-sm text-muted">{r.body}</p>}
          </div>
          <button className="label hover:text-fg" onClick={() => (drop(r.id), void snooze(r.id))}>
            Snooze
          </button>
          <button className="label hover:text-fg" onClick={() => (drop(r.id), void dismiss(r.id))}>
            Done
          </button>
        </div>
      ))}
    </div>
  )
}
