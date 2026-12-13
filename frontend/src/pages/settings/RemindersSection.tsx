import { useState } from 'react'
import { Label, Toggle } from '@/components/shared/Form'
import { KIND_LABEL, deleteReminder, saveReminder, useReminderList, type ReminderInput } from '@/features/reminders/api'
import { PushToggle } from './PushToggle'

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
type Mode = 'daily' | 'interval'

const blank = (): ReminderInput & { id?: number } => ({
  kind: 'custom', title: '', body: '', time_of_day: '09:00', weekdays: [], every_minutes: null,
  window_start: '', window_end: '', fire_at: null, enabled: true, sound: false,
})

export function RemindersSection() {
  const list = useReminderList()
  const [edit, setEdit] = useState<ReturnType<typeof blank> | null>(null)
  const [err, setErr] = useState('')
  const mode: Mode = edit?.every_minutes ? 'interval' : 'daily'

  const submit = async () => {
    setErr('')
    try {
      await saveReminder(edit!)
      setEdit(null)
      await list.refresh()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const describe = (r: ReminderInput) =>
    r.every_minutes ? `every ${r.every_minutes} min, ${r.window_start || '08:00'}–${r.window_end || '21:00'}` : r.time_of_day ? `at ${r.time_of_day}` : r.fire_at ? `once, ${new Date(r.fire_at).toLocaleString()}` : ''

  return (
    <div className="grid gap-6">
      <PushToggle />
      <ul>
        {list.data?.map((r) => (
          <li key={r.id} className="flex items-center gap-3 border-b rule py-2">
            <span className={`flex-1 ${r.enabled ? '' : 'text-muted'}`}>
              {r.title} <span className="text-sm text-muted">· {KIND_LABEL[r.kind]} · {describe(r)}{r.weekdays.length ? ` · ${r.weekdays.map((d) => DAYS[d]).join('')}` : ''}</span>
            </span>
            <button className="label hover:text-fg" onClick={() => setEdit(r)}>edit</button>
            <button className="label hover:text-danger" onClick={() => deleteReminder(r.id).then(list.refresh)}>delete</button>
          </li>
        ))}
        {list.data?.length === 0 && <li className="text-muted">No reminders. Deadlines, meetings and career follow-ups are reminded automatically.</li>}
      </ul>
      {!edit ? (
        <button className="btn self-start" onClick={() => setEdit(blank())}>
          New reminder
        </button>
      ) : (
        <div className="grid gap-4 border border-line p-4">
          <div className="grid grid-cols-[1fr_9rem] gap-4">
            <Label text="Title">
              <input className="field" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} maxLength={200} />
            </Label>
            <Label text="Kind">
              <select className="field bg-bg" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as ReminderInput['kind'] })}>
                {['water', 'meal', 'workout', 'task', 'custom'].map((k) => (
                  <option key={k} value={k}>{KIND_LABEL[k]}</option>
                ))}
              </select>
            </Label>
          </div>
          <div className="flex gap-2">
            <button className={`btn h-8 min-h-0 ${mode === 'daily' ? 'btn-primary' : ''}`} onClick={() => setEdit({ ...edit, every_minutes: null, time_of_day: edit.time_of_day || '09:00', fire_at: null })}>
              At a time
            </button>
            <button className={`btn h-8 min-h-0 ${mode === 'interval' ? 'btn-primary' : ''}`} onClick={() => setEdit({ ...edit, every_minutes: 90, time_of_day: '', fire_at: null, window_start: '09:00', window_end: '21:00' })}>
              Repeating
            </button>
          </div>
          {mode === 'daily' ? (
            <Label text="Time">
              <input type="time" className="field" value={edit.time_of_day} onChange={(e) => setEdit({ ...edit, time_of_day: e.target.value })} />
            </Label>
          ) : (
            <div className="grid grid-cols-3 gap-4">
              <Label text="Every (min)">
                <input type="number" min={15} className="field" value={edit.every_minutes ?? 90} onChange={(e) => setEdit({ ...edit, every_minutes: Number(e.target.value) })} />
              </Label>
              <Label text="From">
                <input type="time" className="field" value={edit.window_start} onChange={(e) => setEdit({ ...edit, window_start: e.target.value })} />
              </Label>
              <Label text="Until">
                <input type="time" className="field" value={edit.window_end} onChange={(e) => setEdit({ ...edit, window_end: e.target.value })} />
              </Label>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1">
            {DAYS.map((d, i) => (
              <button key={i} className={`btn h-8 min-h-0 w-8 px-0 ${edit.weekdays.includes(i) ? 'btn-primary' : ''}`} onClick={() => setEdit({ ...edit, weekdays: edit.weekdays.includes(i) ? edit.weekdays.filter((x) => x !== i) : [...edit.weekdays, i].sort() })}>
                {d}
              </button>
            ))}
            <span className="label pl-2">none = every day</span>
          </div>
          <Toggle label="Enabled" checked={edit.enabled} onChange={(v) => setEdit({ ...edit, enabled: v })} />
          <Toggle label="Play a soft sound" checked={edit.sound} onChange={(v) => setEdit({ ...edit, sound: v })} />
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={!edit.title.trim()} onClick={submit}>Save</button>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}
