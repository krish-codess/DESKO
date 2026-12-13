import { useState } from 'react'
import { Label, Toggle } from '@/components/shared/Form'
import { registry } from '@/components/carousel/registry'
import { profileEntries } from '@/components/carousel/resolveSlides'
import { PROFILES, THEMES } from '@/config/defaults'
import type { ProfileConfig } from '@/types/settings'
import { SaveBar } from './SaveBar'
import { useSection } from './useSection'

export function DisplaySection() {
  const { draft: d, set, save, dirty, status } = useSection('display')
  const [editing, setEditing] = useState<string>(d.active_profile)
  const profile = profileEntries(registry, d, editing)

  const setProfile = (p: ProfileConfig) => set({ profiles: { ...d.profiles, [editing]: p } })
  const move = (i: number, by: number) => {
    const slides = [...profile.slides]
    const j = i + by
    if (j < 0 || j >= slides.length) return
    ;[slides[i], slides[j]] = [slides[j], slides[i]]
    setProfile({ ...profile, slides })
  }
  const edit = (i: number, p: Partial<ProfileConfig['slides'][number]>) =>
    setProfile({ ...profile, slides: profile.slides.map((s, j) => (j === i ? { ...s, ...p } : s)) })

  return (
    <div className="grid gap-8">
      <Label text="Theme">
        <div className="flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <button key={t} className={`btn capitalize ${d.theme === t ? 'btn-primary' : ''}`} onClick={() => set({ theme: t })}>
              {t}
            </button>
          ))}
        </div>
      </Label>
      {d.theme === 'custom' && (
        <div className="flex gap-6">
          {(['bg', 'fg', 'accent'] as const).map((k) => (
            <Label key={k} text={k === 'bg' ? 'Background' : k === 'fg' ? 'Text' : 'Accent'}>
              <input type="color" value={d.custom_colors[k]} onChange={(e) => set({ custom_colors: { ...d.custom_colors, [k]: e.target.value } })} className="h-10 w-16 bg-transparent" />
            </Label>
          ))}
        </div>
      )}
      <div>
        <Toggle label="Rotate slides automatically" checked={d.auto_rotate} onChange={(v) => set({ auto_rotate: v })} />
        <div className="grid grid-cols-2 gap-6 pt-4">
          <Label text="Resume after touch (seconds)">
            <input type="number" min={5} max={3600} className="field" value={d.resume_after_seconds} onChange={(e) => set({ resume_after_seconds: Number(e.target.value) })} />
          </Label>
          <Label text="Transition">
            <select className="field bg-bg" value={d.transition} onChange={(e) => set({ transition: e.target.value as typeof d.transition })}>
              <option value="fade">Fade</option>
              <option value="slide">Slide</option>
              <option value="none">None</option>
            </select>
          </Label>
        </div>
      </div>

      <Label text="Default profile">
        <div className="flex flex-wrap gap-2">
          {PROFILES.map((p) => (
            <button key={p.id} className={`btn ${d.active_profile === p.id ? 'btn-primary' : ''}`} onClick={() => set({ active_profile: p.id })}>
              {p.name}
            </button>
          ))}
        </div>
      </Label>

      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <span className="label">Slides in profile</span>
          <select className="field w-auto bg-bg" value={editing} onChange={(e) => setEditing(e.target.value)} aria-label="Profile to edit">
            {PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <Toggle label="Dense layout (more rows per slide)" checked={profile.density === 'dense'} onChange={(v) => setProfile({ ...profile, density: v ? 'dense' : 'calm' })} />
        <ol className="mt-2">
          {profile.slides.map((s, i) => {
            const def = registry.get(s.id)!
            return (
              <li key={s.id} className="grid grid-cols-[auto_1fr_5rem_auto] items-center gap-3 border-b rule py-2">
                <input type="checkbox" checked={s.enabled} onChange={(e) => edit(i, { enabled: e.target.checked })} aria-label={`Show ${def.title}`} />
                <div className={s.enabled ? '' : 'text-muted'}>
                  <p>{def.title}</p>
                  <p className="text-xs text-muted">{def.description}</p>
                </div>
                <label className="flex items-center gap-1 font-mono text-xs text-muted">
                  <input type="number" min={3} max={3600} className="field w-12 py-1 text-right" value={s.duration} onChange={(e) => edit(i, { duration: Number(e.target.value) })} aria-label={`${def.title} seconds`} />s
                </label>
                <div className="flex">
                  <button className="btn btn-ghost h-8 min-h-0 w-8 px-0" onClick={() => move(i, -1)} aria-label={`Move ${def.title} up`}>
                    ↑
                  </button>
                  <button className="btn btn-ghost h-8 min-h-0 w-8 px-0" onClick={() => move(i, 1)} aria-label={`Move ${def.title} down`}>
                    ↓
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      </div>

      <div>
        <span className="label">Switch profile by time of day</span>
        {d.schedule.map((r, i) => (
          <div key={i} className="mt-2 grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-3">
            <input type="time" className="field" value={r.start} onChange={(e) => set({ schedule: d.schedule.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)) })} aria-label="From" />
            <input type="time" className="field" value={r.end} onChange={(e) => set({ schedule: d.schedule.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)) })} aria-label="Until" />
            <select className="field bg-bg" value={r.profile} onChange={(e) => set({ schedule: d.schedule.map((x, j) => (j === i ? { ...x, profile: e.target.value } : x)) })} aria-label="Profile">
              {PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button className="text-muted hover:text-danger" onClick={() => set({ schedule: d.schedule.filter((_, j) => j !== i) })} aria-label="Remove rule">
              ✕
            </button>
          </div>
        ))}
        <button className="label mt-3 hover:text-fg" onClick={() => set({ schedule: [...d.schedule, { start: '09:00', end: '17:00', profile: 'focus' }] })}>
          + Add rule
        </button>
      </div>
      <SaveBar dirty={dirty} status={status} onSave={() => save()} />
    </div>
  )
}
