import { Bar } from '@/components/shared/Meter'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { duration, ml } from '@/utils/format'
import { summarise, useProgress } from './api'

export default function ProgressSlide(_: SlideProps) {
  const res = useProgress()
  return (
    <SlideFrame label="Progress" stale={res.stale && !!res.data}>
      <StateView resource={res}>
        {(p) => {
          const total = p.tasks.done + p.tasks.open
          return (
            <div className="flex h-full flex-col justify-between gap-6">
              <p className="text-3xl font-light leading-tight tracking-tight sm:text-4xl" data-testid="progress-summary">
                {summarise(p)}
              </p>
              <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                <Line k="Tasks" v={total ? `${p.tasks.done} / ${total}` : '—'} bar={total ? p.tasks.done : null} max={total} />
                <Line k="Focus" v={duration(p.focus_minutes)} bar={null} />
                <Line k="Water" v={p.water.target_ml ? `${ml(p.water.ml)} / ${ml(p.water.target_ml)}` : ml(p.water.ml)} bar={p.water.target_ml ? p.water.ml : null} max={p.water.target_ml ?? 1} tone="blue" />
                <Line k="Protein" v={p.protein.target_g ? `${Math.round(p.protein.g)} / ${p.protein.target_g} g` : `${Math.round(p.protein.g)} g`} bar={p.protein.target_g ? p.protein.g : null} max={p.protein.target_g ?? 1} tone="accent-2" />
                <Line k="Workout" v={p.workout.done ? 'Done' : p.workout.planned ? 'Planned' : 'Rest day'} bar={null} />
                <Line k="Meals" v={p.meals.planned ? `${p.meals.eaten} / ${p.meals.planned}` : '—'} bar={p.meals.planned ? p.meals.eaten : null} max={p.meals.planned || 1} tone="accent-2" />
              </div>
            </div>
          )
        }}
      </StateView>
    </SlideFrame>
  )
}

function Line({ k, v, bar, max = 1, tone = 'green' }: { k: string; v: string; bar: number | null; max?: number; tone?: 'green' | 'blue' | 'accent-2' }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="label">{k}</span>
        <span className="font-mono text-sm">{v}</span>
      </div>
      {bar !== null && (
        <div className="mt-2">
          <Bar value={bar} max={max} tone={tone} label={k} />
        </div>
      )}
    </div>
  )
}
