import { useState } from 'react'
import { Ring } from '@/components/shared/Meter'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { ml } from '@/utils/format'
import { addWater, undoWater, useHydration } from './api'

export default function HydrationSlide({ onInteract }: SlideProps) {
  const res = useHydration()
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
    <SlideFrame label="Water" stale={res.stale && !!res.data}>
      <StateView resource={res}>
        {(h) => {
          const peak = Math.max(h.target_ml ?? 0, ...h.history.map((x) => x.ml), 1)
          return (
            <div className="flex h-full flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="flex flex-col items-center gap-3 sm:items-start">
                <Ring value={h.consumed_ml} max={h.target_ml ?? Math.max(h.consumed_ml, 1)} size={210} tone="blue">
                  <div>
                    <p className="text-4xl font-light" data-testid="water-consumed">{ml(h.consumed_ml)}</p>
                    <p className="label mt-1">{h.target_ml ? `of ${ml(h.target_ml)}` : 'no target set'}</p>
                  </div>
                </Ring>
                {h.remaining_ml !== null && (
                  <p className="text-sm text-muted">{h.remaining_ml > 0 ? `${ml(h.remaining_ml)} to go` : 'Target reached'}</p>
                )}
              </div>
              <div className="flex flex-col gap-4 sm:w-64">
                <div className="flex gap-2">
                  <button className="btn btn-primary flex-1" disabled={busy} onClick={() => act(() => addWater(h.step_ml))}>
                    + {ml(h.step_ml)}
                  </button>
                  <button className="btn" disabled={busy} onClick={() => act(() => addWater(h.step_ml * 2))}>
                    + {ml(h.step_ml * 2)}
                  </button>
                </div>
                {h.entries[0] && (
                  <button className="label self-start underline-offset-4 hover:underline" disabled={busy} onClick={() => act(() => undoWater(h.entries[0].id))}>
                    Undo last ({ml(h.entries[0].amount_ml)})
                  </button>
                )}
                <div className="flex h-16 items-end gap-1.5" aria-label="Last 7 days">
                  {h.history.map((d) => (
                    <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}: ${ml(d.ml)}`}>
                      <div className="w-full bg-blue/70" style={{ height: `${Math.max(2, (d.ml / peak) * 48)}px` }} />
                      <span className="font-mono text-[10px] text-muted">{new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}
