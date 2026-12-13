import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Bar } from '@/components/shared/Meter'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { repeatYesterday, setEaten, useMeals } from './api'

export default function NutritionSlide({ onInteract }: SlideProps) {
  const res = useMeals()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const act = async (fn: () => Promise<void>) => {
    onInteract()
    setBusy(true)
    setErr('')
    try {
      await fn()
      await res.refresh()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <SlideFrame label="Nutrition" stale={res.stale && !!res.data}>
      <StateView resource={res}>
        {(m) => (
          <div className="flex h-full flex-col gap-5">
            <div className="grid grid-cols-2 gap-6">
              <Target label="Protein" value={m.protein_g} target={m.protein_target_g} unit="g" />
              {m.track_calories && <Target label="Calories" value={m.calories ?? 0} target={m.calorie_target} unit="kcal" />}
            </div>
            {m.meals.length === 0 ? (
              <div className="flex flex-1 flex-col justify-end gap-3 pb-2">
                <p className="text-2xl font-light">No meals planned today.</p>
                <div className="flex gap-2">
                  <button className="btn" disabled={busy} onClick={() => act(repeatYesterday)}>
                    Repeat yesterday
                  </button>
                  <Link to="/settings#health" className="btn btn-ghost">
                    Plan meals
                  </Link>
                </div>
                {err && <p className="text-sm text-muted">{err}</p>}
              </div>
            ) : (
              <ul className="min-h-0 flex-1 overflow-y-auto border-t rule">
                {m.meals.map((meal) => (
                  <li key={meal.id} className="flex items-center gap-3 border-b rule">
                    <button
                      role="checkbox"
                      aria-checked={!!meal.eaten_at}
                      aria-label={`${meal.eaten_at ? 'Unmark' : 'Mark eaten'} ${meal.name}`}
                      disabled={busy}
                      onClick={() => act(() => setEaten(meal.id, !meal.eaten_at))}
                      className="grid h-11 w-11 shrink-0 place-items-center"
                    >
                      <span className={`h-5 w-5 rounded-full border ${meal.eaten_at ? 'border-accent-2 bg-accent-2' : 'border-muted'}`} />
                    </button>
                    <span className="w-14 shrink-0 font-mono text-sm text-muted">{meal.planned_time || '—'}</span>
                    <span className={`flex-1 truncate py-2.5 ${meal.eaten_at ? 'text-muted' : ''}`}>{meal.name}</span>
                    <span className="font-mono text-xs text-muted">
                      {meal.protein_g !== null && `${meal.protein_g}g`}
                      {m.track_calories && meal.calories !== null && ` · ${meal.calories}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {m.dietary_notes && <p className="label normal-case tracking-normal">{m.dietary_notes}</p>}
          </div>
        )}
      </StateView>
    </SlideFrame>
  )
}

function Target({ label, value, target, unit }: { label: string; value: number; target: number | null; unit: string }) {
  return (
    <div>
      <p className="label">{label}</p>
      <p className="mt-1 text-4xl font-light tracking-tight">
        {Math.round(value)}
        <span className="text-lg text-muted">
          {target ? ` / ${target}` : ''} {unit}
        </span>
      </p>
      <div className="mt-3">{target ? <Bar value={value} max={target} tone="accent-2" label={label} /> : <p className="text-xs text-muted">No target set</p>}</div>
    </div>
  )
}
