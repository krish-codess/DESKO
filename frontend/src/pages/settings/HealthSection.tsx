import { useState } from 'react'
import { Label, Toggle } from '@/components/shared/Form'
import { addMeal, removeMeal, useMeals } from '@/features/nutrition/api'
import { deletePlan, savePlan, usePlans } from '@/features/workout/api'
import type { Exercise, WorkoutPlan } from '@/features/workout/types'
import { SaveBar } from './SaveBar'
import { useSection } from './useSection'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const num = (v: string) => (v === '' ? null : Number(v))

export function HealthSection() {
  const { draft: h, set, save, dirty, status } = useSection('health')
  return (
    <div className="grid gap-10">
      <div>
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
          <Label text="Water target (ml)">
            <input type="number" className="field" min={250} max={10000} value={h.water_target_ml ?? ''} onChange={(e) => set({ water_target_ml: num(e.target.value) })} />
          </Label>
          <Label text="Quick-add size (ml)">
            <input type="number" className="field" min={50} max={1000} value={h.water_step_ml} onChange={(e) => set({ water_step_ml: Number(e.target.value) })} />
          </Label>
          <Label text="Protein target (g)">
            <input type="number" className="field" min={1} max={500} value={h.protein_target_g ?? ''} onChange={(e) => set({ protein_target_g: num(e.target.value) })} />
          </Label>
        </div>
        <Toggle label="Track calories" checked={h.track_calories} onChange={(v) => set({ track_calories: v })} />
        {h.track_calories && (
          <Label text="Calorie target">
            <input type="number" className="field" min={500} max={10000} value={h.calorie_target ?? ''} onChange={(e) => set({ calorie_target: num(e.target.value) })} />
          </Label>
        )}
        <div className="mt-4">
          <Label text="Dietary notes">
            <input className="field" maxLength={500} value={h.dietary_notes} onChange={(e) => set({ dietary_notes: e.target.value })} />
          </Label>
        </div>
        <SaveBar dirty={dirty} status={status} onSave={() => save()} />
      </div>
      <MealPlanner />
      <WorkoutPlans />
    </div>
  )
}

function MealPlanner() {
  const meals = useMeals()
  const [name, setName] = useState('')
  const [time, setTime] = useState('')
  const [protein, setProtein] = useState('')
  const [kcal, setKcal] = useState('')
  const add = async () => {
    await addMeal({ name, planned_time: time, protein_g: num(protein), calories: num(kcal) })
    setName('')
    setProtein('')
    setKcal('')
    await meals.refresh()
  }
  return (
    <div>
      <h3 className="label mb-3">Today's meals</h3>
      <ul>
        {meals.data?.meals.map((m) => (
          <li key={m.id} className="grid grid-cols-[4rem_1fr_auto_auto] gap-3 border-b rule py-2">
            <span className="font-mono text-sm text-muted">{m.planned_time || '—'}</span>
            <span>{m.name}</span>
            <span className="font-mono text-xs text-muted">{m.protein_g !== null && `${m.protein_g}g`}</span>
            <button className="text-muted hover:text-danger" onClick={() => removeMeal(m.id).then(meals.refresh)} aria-label={`Remove ${m.name}`}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form className="mt-3 grid grid-cols-[1fr_6rem_5rem_5rem_auto] items-end gap-2" onSubmit={(e) => (e.preventDefault(), void add())}>
        <input className="field" placeholder="Meal" value={name} onChange={(e) => setName(e.target.value)} required aria-label="Meal name" />
        <input className="field" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" />
        <input className="field" type="number" placeholder="Protein g" value={protein} onChange={(e) => setProtein(e.target.value)} aria-label="Protein grams" />
        <input className="field" type="number" placeholder="kcal" value={kcal} onChange={(e) => setKcal(e.target.value)} aria-label="Calories" />
        <button className="btn">Add</button>
      </form>
      <p className="mt-2 text-xs text-muted">Plan today here; tomorrow, "Repeat yesterday" on the Nutrition slide copies the list.</p>
    </div>
  )
}

const blankPlan = (): Omit<WorkoutPlan, 'id'> & { id?: number } => ({ name: '', weekdays: [], exercises: [], est_minutes: 45 })

function WorkoutPlans() {
  const plans = usePlans()
  const [edit, setEdit] = useState<ReturnType<typeof blankPlan> | null>(null)
  const [err, setErr] = useState('')
  const setEx = (i: number, p: Partial<Exercise>) => setEdit((e) => e && { ...e, exercises: e.exercises.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const submit = async () => {
    try {
      await savePlan(edit!)
      setEdit(null)
      await plans.refresh()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div>
      <h3 className="label mb-3">Workout plans</h3>
      <ul>
        {plans.data?.map((p) => (
          <li key={p.id} className="flex items-center gap-3 border-b rule py-2">
            <span className="flex-1">{p.name}</span>
            <span className="font-mono text-xs text-muted">{p.weekdays.length ? p.weekdays.map((d) => DAYS[d]).join(' ') : 'any day'}</span>
            <button className="label hover:text-fg" onClick={() => setEdit(p)}>edit</button>
            <button className="label hover:text-danger" onClick={() => deletePlan(p.id).then(plans.refresh)}>delete</button>
          </li>
        ))}
      </ul>
      {!edit && (
        <button className="btn mt-3" onClick={() => setEdit(blankPlan())}>
          New plan
        </button>
      )}
      {edit && (
        <div className="mt-4 grid gap-4 border border-line p-4">
          <div className="grid grid-cols-[1fr_6rem] gap-4">
            <Label text="Name">
              <input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Label>
            <Label text="Minutes">
              <input type="number" className="field" min={5} value={edit.est_minutes} onChange={(e) => setEdit({ ...edit, est_minutes: Number(e.target.value) })} />
            </Label>
          </div>
          <div className="flex flex-wrap gap-1">
            {DAYS.map((d, i) => (
              <button
                key={d}
                className={`btn h-8 min-h-0 px-3 ${edit.weekdays.includes(i) ? 'btn-primary' : ''}`}
                onClick={() => setEdit({ ...edit, weekdays: edit.weekdays.includes(i) ? edit.weekdays.filter((x) => x !== i) : [...edit.weekdays, i].sort() })}
              >
                {d}
              </button>
            ))}
            <span className="label self-center pl-2">none = any day</span>
          </div>
          {edit.exercises.map((x, i) => (
            <div key={i} className="grid grid-cols-[1fr_4rem_5rem_auto] gap-2">
              <input className="field" placeholder="Exercise" value={x.name} onChange={(e) => setEx(i, { name: e.target.value })} aria-label="Exercise" />
              <input className="field" type="number" placeholder="Sets" value={x.sets ?? ''} onChange={(e) => setEx(i, { sets: num(e.target.value) })} aria-label="Sets" />
              <input className="field" placeholder="Reps" value={x.reps} onChange={(e) => setEx(i, { reps: e.target.value })} aria-label="Reps" />
              <button className="text-muted hover:text-danger" onClick={() => setEdit({ ...edit, exercises: edit.exercises.filter((_, j) => j !== i) })} aria-label="Remove exercise">
                ✕
              </button>
            </div>
          ))}
          <button className="label self-start hover:text-fg" onClick={() => setEdit({ ...edit, exercises: [...edit.exercises, { name: '', sets: 3, reps: '10', minutes: null }] })}>
            + Exercise
          </button>
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={!edit.name.trim() || edit.exercises.some((x) => !x.name.trim())} onClick={submit}>
              Save plan
            </button>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
