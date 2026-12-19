import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/app/providers/AuthProvider'
import { useSettings } from '@/app/providers/SettingsProvider'
import { Label, Toggle } from '@/components/shared/Form'
import { LocationSearch } from '@/components/shared/LocationSearch'
import { PROFILES, THEMES } from '@/config/defaults'
import { saveReminder } from '@/features/reminders/api'
import type { SettingsDoc } from '@/types/settings'

const STEPS = ['You', 'Place & time', 'Health', 'Privacy', 'Display'] as const

/**
 * Collects each user's own settings. Nothing is assumed: health targets stay empty unless
 * entered, app tracking stays off unless enabled.
 */
export default function Onboarding() {
  const { user, updateUser } = useAuth()
  const { settings, update } = useSettings()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(user?.display_name ?? '')
  const [tz, setTz] = useState(user?.timezone && user.timezone !== 'UTC' ? user.timezone : Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [doc, setDoc] = useState<SettingsDoc>(settings)
  const [waterReminder, setWaterReminder] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = <K extends keyof SettingsDoc>(k: K, v: Partial<SettingsDoc[K]>) => setDoc((d) => ({ ...d, [k]: { ...d[k], ...v } }))
  const num = (v: string) => (v === '' ? null : Number(v))

  const finish = async () => {
    setBusy(true)
    setErr('')
    try {
      await update(doc)
      if (waterReminder && doc.health.water_target_ml) {
        await saveReminder({ kind: 'water', title: 'Drink some water', body: '', time_of_day: '', weekdays: [], every_minutes: 90, window_start: doc.preferences.workday_start, window_end: doc.preferences.workday_end, fire_at: null, enabled: true, sound: false })
      }
      await updateUser({ display_name: name, timezone: tz, onboarded: true })
      nav('/', { replace: true })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // A real form, so the browser checks each step's fields (e.g. min/max) before moving on.
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (step < STEPS.length - 1) setStep((s) => s + 1)
    else void finish()
  }

  return (
    <form onSubmit={next} className="mx-auto flex min-h-dvh max-w-xl flex-col px-6 py-8">
      <p className="font-mono text-sm tracking-[0.25em]">DESKOS</p>
      <ol className="mt-8 flex gap-1" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={`h-px flex-1 ${i <= step ? 'bg-fg' : 'bg-line'}`} aria-current={i === step ? 'step' : undefined} />
        ))}
      </ol>
      <p className="label mt-3">
        {step + 1} / {STEPS.length} · {STEPS[step]}
      </p>
      <div className="flex-1 py-8">
        {step === 0 && (
          <Section title="What should we call you?">
            <input className="field text-2xl" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" maxLength={80} />
          </Section>
        )}
        {step === 1 && (
          <Section title="Where and when">
            <Label text="Location for weather (optional)">
              <LocationSearch value={doc.preferences.location} onChange={(location) => set('preferences', { location })} />
            </Label>
            <Label text="Time zone">
              <input className="field" value={tz} onChange={(e) => setTz(e.target.value)} />
            </Label>
            <div className="grid grid-cols-2 gap-6">
              <Label text="Day starts">
                <input type="time" className="field" value={doc.preferences.workday_start} onChange={(e) => set('preferences', { workday_start: e.target.value })} />
              </Label>
              <Label text="Day ends">
                <input type="time" className="field" value={doc.preferences.workday_end} onChange={(e) => set('preferences', { workday_end: e.target.value })} />
              </Label>
            </div>
            <Toggle label="24-hour clock" checked={doc.preferences.clock_24h} onChange={(v) => set('preferences', { clock_24h: v })} />
            <Toggle label="Imperial units (°F, mph)" checked={doc.preferences.units === 'imperial'} onChange={(v) => set('preferences', { units: v ? 'imperial' : 'metric' })} />
          </Section>
        )}
        {step === 2 && (
          <Section title="Your targets" note="All optional. Leave blank to track without a target. DESKOS doesn't suggest health goals.">
            <div className="grid grid-cols-2 gap-6">
              <Label text="Water per day (ml)">
                <input type="number" min={250} max={10000} className="field" value={doc.health.water_target_ml ?? ''} onChange={(e) => set('health', { water_target_ml: num(e.target.value) })} />
              </Label>
              <Label text="Protein per day (g)">
                <input type="number" min={1} max={500} className="field" value={doc.health.protein_target_g ?? ''} onChange={(e) => set('health', { protein_target_g: num(e.target.value) })} />
              </Label>
            </div>
            <Toggle label="Track calories" checked={doc.health.track_calories} onChange={(v) => set('health', { track_calories: v })} />
            {doc.health.track_calories && (
              <Label text="Calories per day">
                <input type="number" min={500} max={10000} className="field" value={doc.health.calorie_target ?? ''} onChange={(e) => set('health', { calorie_target: num(e.target.value) })} />
              </Label>
            )}
            <Label text="Dietary preferences or notes">
              <input className="field" maxLength={500} value={doc.health.dietary_notes} onChange={(e) => set('health', { dietary_notes: e.target.value })} placeholder="e.g. vegetarian" />
            </Label>
            {doc.health.water_target_ml && <Toggle label="Remind me to drink water every 90 minutes during my day" checked={waterReminder} onChange={setWaterReminder} />}
          </Section>
        )}
        {step === 3 && (
          <Section title="Laptop monitoring" note="The laptop agent always reports system health (CPU, memory, disk…). Application tracking is separate and off unless you turn it on.">
            <Toggle label="Track which application is in the foreground" checked={doc.privacy.track_active_apps} onChange={(v) => set('privacy', { track_active_apps: v })} />
            {doc.privacy.track_active_apps && (
              <Toggle label="Also store window titles (may include document names)" checked={doc.privacy.store_window_titles} onChange={(v) => set('privacy', { store_window_titles: v })} />
            )}
          </Section>
        )}
        {step === 4 && (
          <Section title="How it looks">
            <Label text="Theme">
              <div className="flex flex-wrap gap-2">
                {THEMES.filter((t) => t !== 'custom').map((t) => (
                  <button key={t} type="button" className={`btn capitalize ${doc.display.theme === t ? 'btn-primary' : ''}`} onClick={() => set('display', { theme: t })}>
                    {t}
                  </button>
                ))}
              </div>
            </Label>
            <Label text="Start with profile">
              <div className="grid gap-2">
                {PROFILES.map((p) => (
                  <button key={p.id} type="button" className={`flex justify-between border-b rule py-2 text-left ${doc.display.active_profile === p.id ? 'text-fg' : 'text-muted'}`} onClick={() => set('display', { active_profile: p.id })}>
                    <span>{p.name}</span>
                    <span className="text-sm">{p.note}</span>
                  </button>
                ))}
              </div>
            </Label>
          </Section>
        )}
      </div>
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      <div className="flex justify-between">
        <button type="button" className="btn btn-ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          Back
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {step < STEPS.length - 1 ? 'Continue' : busy ? 'Saving…' : 'Finish'}
        </button>
      </div>
    </form>
  )
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="display text-4xl">{title}</h1>
        {note && <p className="mt-3 text-sm text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}
