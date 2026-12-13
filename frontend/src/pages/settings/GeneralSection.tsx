import { useState } from 'react'
import { useAuth } from '@/app/providers/AuthProvider'
import { Label, Toggle } from '@/components/shared/Form'
import { LocationSearch } from '@/components/shared/LocationSearch'
import { post } from '@/services/api/client'
import { SaveBar } from './SaveBar'
import { useSection } from './useSection'

export function GeneralSection() {
  const { user, updateUser } = useAuth()
  const { draft: p, set, save, dirty, status } = useSection('preferences')
  const [name, setName] = useState(user?.display_name ?? '')
  const [tz, setTz] = useState(user?.timezone ?? 'UTC')
  const userDirty = name !== user?.display_name || tz !== user?.timezone

  const saveAll = async () => {
    if (userDirty) await updateUser({ display_name: name, timezone: tz })
    if (dirty) await save()
    // Quiet hours and time zone affect when reminders fire.
    await post('/api/reminders/reschedule-all').catch(() => {})
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Label text="Name">
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </Label>
        <Label text="Time zone">
          <div className="flex gap-2">
            <input className="field" value={tz} onChange={(e) => setTz(e.target.value)} />
            <button className="btn shrink-0" onClick={() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone)}>
              Detect
            </button>
          </div>
        </Label>
      </div>
      <Label text="Weather location">
        <LocationSearch value={p.location} onChange={(location) => set({ location })} />
      </Label>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Label text="Day starts">
          <input type="time" className="field" value={p.workday_start} onChange={(e) => set({ workday_start: e.target.value })} />
        </Label>
        <Label text="Day ends">
          <input type="time" className="field" value={p.workday_end} onChange={(e) => set({ workday_end: e.target.value })} />
        </Label>
        <Label text="Focus minutes">
          <input type="number" min={5} max={180} className="field" value={p.focus_minutes} onChange={(e) => set({ focus_minutes: Number(e.target.value) })} />
        </Label>
        <Label text="Break minutes">
          <input type="number" min={1} max={60} className="field" value={p.break_minutes} onChange={(e) => set({ break_minutes: Number(e.target.value) })} />
        </Label>
      </div>
      <div>
        <Toggle label="24-hour clock" checked={p.clock_24h} onChange={(v) => set({ clock_24h: v })} />
        <Toggle label="Show seconds" checked={p.show_seconds} onChange={(v) => set({ show_seconds: v })} />
        <Toggle label="Imperial units" checked={p.units === 'imperial'} onChange={(v) => set({ units: v ? 'imperial' : 'metric' })} />
        <Toggle label="Quiet hours (reminders wait until they end)" checked={!!p.quiet_hours} onChange={(v) => set({ quiet_hours: v ? { start: '22:30', end: '07:00' } : null })} />
      </div>
      {p.quiet_hours && (
        <div className="grid grid-cols-2 gap-6">
          <Label text="Quiet from">
            <input type="time" className="field" value={p.quiet_hours.start} onChange={(e) => set({ quiet_hours: { ...p.quiet_hours!, start: e.target.value } })} />
          </Label>
          <Label text="Quiet until">
            <input type="time" className="field" value={p.quiet_hours.end} onChange={(e) => set({ quiet_hours: { ...p.quiet_hours!, end: e.target.value } })} />
          </Label>
        </div>
      )}
      <SaveBar dirty={dirty || userDirty} status={status} onSave={saveAll} />
    </div>
  )
}
