import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/shared/Sheet'
import { addNote } from '@/features/notes/api'
import { useDictation } from '@/features/notes/useDictation'
import { saveReminder } from '@/features/reminders/api'
import { createTask } from '@/features/tasks/api'

type Kind = 'task' | 'note' | 'reminder'

/**
 * One small form for task / note / reminder. Voice uses the browser's speech recognition when
 * available; otherwise type, or use OS dictation (Gboard mic, Win+H, Wispr Flow) in the field.
 */
export function QuickCapture({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('task')
  const [text, setText] = useState('')
  const [priority, setPriority] = useState(2)
  const [due, setDue] = useState('')
  const [category, setCategory] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const nav = useNavigate()
  const dict = useDictation((t) => setText((c) => (c ? `${c} ${t}` : t)))

  const reset = () => {
    setText('')
    setDue('')
    setCategory('')
    setPriority(2)
  }

  const submit = async () => {
    const value = text.trim()
    if (!value) return
    setBusy(true)
    setMsg('')
    try {
      const at = due ? new Date(due).toISOString() : null
      if (kind === 'task') await createTask({ title: value, priority, due_at: at })
      if (kind === 'note') await addNote(value, category)
      if (kind === 'reminder') {
        if (!at) throw new Error('Pick a time for the reminder')
        await saveReminder({ kind: 'custom', title: value, body: '', time_of_day: '', weekdays: [], every_minutes: null, window_start: '', window_end: '', fire_at: at, enabled: true, sound: true })
      }
      reset()
      setMsg(`${kind[0].toUpperCase() + kind.slice(1)} saved.`)
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Capture">
      <div className="mb-5 flex gap-1" role="tablist">
        {(['task', 'note', 'reminder'] as Kind[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={`btn h-9 min-h-0 capitalize ${kind === k ? 'btn-primary' : ''}`} onClick={() => setKind(k)}>
            {k}
          </button>
        ))}
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            className="field min-h-[3.5rem] resize-none text-lg"
            rows={2}
            autoFocus
            placeholder={dict.listening ? 'Listening…' : kind === 'task' ? 'What needs doing?' : kind === 'note' ? 'Write it down' : 'Remind me to…'}
            value={dict.interim ? `${text} ${dict.interim}` : text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Capture text"
          />
          {dict.supported && (
            <button type="button" className={`btn h-10 min-h-0 w-10 px-0 ${dict.listening ? 'border-accent-2 text-accent-2' : ''}`} onClick={() => (dict.listening ? dict.stop() : dict.start())} aria-label={dict.listening ? 'Stop dictation' : 'Dictate'}>
              ●
            </button>
          )}
        </div>
        {dict.error && <p className="text-sm text-warn">{dict.error}</p>}
        {kind !== 'note' && (
          <label className="flex flex-col gap-1">
            <span className="label">{kind === 'task' ? 'Deadline (optional)' : 'When'}</span>
            <input type="datetime-local" className="field" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        )}
        {kind === 'task' && (
          <div className="flex items-center gap-2">
            <span className="label mr-2">Priority</span>
            {[1, 2, 3].map((p) => (
              <button type="button" key={p} className={`btn h-8 min-h-0 px-3 ${priority === p ? 'btn-primary' : ''}`} onClick={() => setPriority(p)}>
                {p === 1 ? 'High' : p === 2 ? 'Normal' : 'Low'}
              </button>
            ))}
          </div>
        )}
        {kind === 'note' && (
          <label className="flex flex-col gap-1">
            <span className="label">Category (optional)</span>
            <input className="field" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} />
          </label>
        )}
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" disabled={busy || !text.trim()}>
            Save
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => (onClose(), nav('/plan'))}>
            Plan my day instead →
          </button>
        </div>
        {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
      </form>
    </Sheet>
  )
}
