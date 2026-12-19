import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSettings } from '@/app/providers/SettingsProvider'
import { useDictation } from '@/features/notes/useDictation'
import {
  alfredToday,
  approvePlan,
  deletePlaybook,
  getPlaybook,
  parsePlan,
  proposePlan,
  uploadPlaybook,
  type ApprovedItem,
  type ParsedItem,
  type Playbook,
  type Proposal,
} from '@/features/planning/api'
import { duration, timeOf } from '@/utils/format'

type Stage = 'input' | 'items' | 'review' | 'done'

const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const withTime = (iso: string, hhmm: string) => {
  const d = new Date(iso)
  const [h, m] = hhmm.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

/**
 * Morning planning: speak or type → review parsed items → review proposed schedule → approve.
 * Nothing is written to tasks or the calendar before the final Approve.
 */
export default function Plan() {
  const h24 = useSettings().settings.preferences.clock_24h
  const [stage, setStage] = useState<Stage>('input')
  const [text, setText] = useState('')
  const [items, setItems] = useState<ParsedItem[]>([])
  const [source, setSource] = useState('')
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [rows, setRows] = useState<(ApprovedItem & { conflict: string; fixed: boolean })[]>([])
  const [result, setResult] = useState<{ tasks: number; events: number; errors: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [playbook, setPlaybook] = useState<Playbook | null>(null)
  const [note, setNote] = useState('')
  const dict = useDictation((t) => setText((c) => (c ? `${c} ${t}` : t)))

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    getPlaybook().then(setPlaybook, () => {})
  }, [])

  const upload = (file: File | undefined) => file && run(async () => setPlaybook(await uploadPlaybook(file)))
  const forget = () => run(async () => (await deletePlaybook(), setPlaybook(null)))

  const fromRoutine = () =>
    run(async () => {
      dict.stop()
      const r = await alfredToday()
      setItems(r.items)
      setNote(r.note)
      setSource(r.source === 'ai' ? `${r.day}'s routine, adjusted with AI` : r.warning ?? `${r.day}'s routine as written (no AI key configured)`)
      setStage('items')
    })

  const parse = () =>
    run(async () => {
      dict.stop()
      setNote('')
      const r = await parsePlan(text)
      setItems(r.items)
      setSource(r.source === 'ai' ? 'Parsed with AI' : r.warning ?? 'Parsed with basic rules (no AI key configured)')
      setStage('items')
    })

  const propose = () =>
    run(async () => {
      const p = await proposePlan(items)
      setProposal(p)
      setRows(p.proposal.map((x) => ({ ...x, create_event: !x.fixed && !!x.start })))
      setStage('review')
    })

  const approve = () =>
    run(async () => {
      setResult(await approvePlan(rows.map(({ title, start, end, priority, create_event }) => ({ title, start, end, priority, create_event }))))
      setStage('done')
    })

  const editItem = (i: number, p: Partial<ParsedItem>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const editRow = (i: number, p: Partial<(typeof rows)[number]>) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)))

  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto px-6 py-8">
      <p className="label">Plan · {['input', 'items', 'review', 'done'].indexOf(stage) + 1} / 4</p>
      {stage === 'input' && (
        <section className="mt-6">
          <h1 className="display text-5xl">What's on today?</h1>
          <p className="mt-3 text-muted">Say or type everything at once, e.g. "finish my assignment, prepare for the interview, work out for an hour and attend my meeting at four."</p>
          <textarea
            className="field mt-8 min-h-40 resize-y text-xl"
            value={dict.interim ? `${text} ${dict.interim}` : text}
            onChange={(e) => setText(e.target.value)}
            placeholder={dict.listening ? 'Listening…' : 'Type here, or use the microphone / your keyboard dictation'}
            aria-label="Today's plan"
          />
          {dict.error && <p className="mt-2 text-sm text-warn">{dict.error}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            {dict.supported && (
              <button className={`btn ${dict.listening ? 'border-accent-2 text-accent-2' : ''}`} onClick={() => (dict.listening ? dict.stop() : dict.start())}>
                {dict.listening ? '■ Stop' : '● Speak'}
              </button>
            )}
            <button className="btn btn-primary" disabled={busy || !text.trim()} onClick={parse}>
              {busy ? 'Reading…' : 'Continue'}
            </button>
          </div>
          {!dict.supported && <p className="mt-4 text-xs text-muted">This browser has no built-in speech recognition. Use your keyboard's mic (Gboard), Windows dictation (Win+H) or Wispr Flow in the text box.</p>}

          <div className="mt-10 border-t rule pt-6">
            <p className="label">Alfred · your routine</p>
            {playbook ? (
              <>
                <p className="mt-2 text-sm text-muted">
                  {playbook.filename} · {playbook.tabs.length} tabs ·{' '}
                  {playbook.routine_days.length ? `routine for ${playbook.routine_days.map((d) => d.slice(0, 3)).join(', ')}` : 'no day-by-time grid found'}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button className="btn btn-primary" disabled={busy} onClick={fromRoutine}>
                    {busy ? 'Thinking…' : 'Plan today from my routine'}
                  </button>
                  <label className="btn btn-ghost cursor-pointer">
                    Replace file
                    <input type="file" accept=".xlsx" className="sr-only" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
                  </label>
                  <button className="label hover:text-danger" disabled={busy} onClick={forget}>
                    Remove
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm text-muted">Upload your weekly routine as an .xlsx file. A tab with times down the side and days across the top becomes each day's plan; the other tabs (targets, notes) guide how Alfred rearranges it.</p>
                <label className="btn mt-4 inline-block cursor-pointer">
                  Upload spreadsheet
                  <input type="file" accept=".xlsx" className="sr-only" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
                </label>
              </>
            )}
          </div>
        </section>
      )}

      {stage === 'items' && (
        <section className="mt-6">
          <h1 className="display text-4xl">Check the list</h1>
          <p className="label mt-2 normal-case tracking-normal">{source}</p>
          {note && <p className="mt-4 border-l-2 border-accent pl-3 italic">{note}</p>}
          <div className="mt-6">
            <div className="label grid grid-cols-[1fr_4.5rem_4.5rem_5rem_2rem] gap-2 border-b rule pb-2">
              <span>Item</span>
              <span>Min</span>
              <span>At</span>
              <span>Priority</span>
              <span />
            </div>
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[1fr_4.5rem_4.5rem_5rem_2rem] items-center gap-2 border-b rule">
                <input className="field border-0" value={it.title} onChange={(e) => editItem(i, { title: e.target.value })} aria-label="Title" />
                <input className="field border-0 font-mono" type="number" min={5} max={720} value={it.duration_min} onChange={(e) => editItem(i, { duration_min: Number(e.target.value) || 5 })} aria-label="Minutes" />
                <input className="field border-0 font-mono text-sm" type="time" value={it.fixed_time ?? ''} onChange={(e) => editItem(i, { fixed_time: e.target.value || null })} aria-label="Fixed time" />
                <select className="field border-0 bg-bg text-sm" value={it.priority} onChange={(e) => editItem(i, { priority: Number(e.target.value) })} aria-label="Priority">
                  <option value={1}>High</option>
                  <option value={2}>Normal</option>
                  <option value={3}>Low</option>
                </select>
                <button className="text-muted hover:text-danger" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove">
                  ✕
                </button>
              </div>
            ))}
            <button className="label mt-3 hover:text-fg" onClick={() => setItems((xs) => [...xs, { title: '', duration_min: 30, priority: 2, fixed_time: null, deadline: null }])}>
              + Add item
            </button>
          </div>
          <div className="mt-8 flex gap-3">
            <button className="btn btn-ghost" onClick={() => setStage('input')}>
              Back
            </button>
            <button className="btn btn-primary" disabled={busy || !items.length || items.some((i) => !i.title.trim())} onClick={propose}>
              Suggest a schedule
            </button>
          </div>
        </section>
      )}

      {stage === 'review' && proposal && (
        <section className="mt-6">
          <h1 className="display text-4xl">Proposed day</h1>
          <p className="mt-2 text-sm text-muted">
            {duration(proposal.free_minutes)} free between {timeOf(proposal.window.start, h24)} and {timeOf(proposal.window.end, h24)}. Adjust times, choose which items go on your calendar, then approve.
          </p>
          {note && <p className="mt-4 border-l-2 border-accent pl-3 italic">{note}</p>}
          {proposal.warnings.map((w) => (
            <p key={w.provider} className="mt-2 text-sm text-warn">{w.message}</p>
          ))}
          <ol className="mt-6">
            {proposal.existing
              .filter((e) => !e.all_day)
              .map((e) => (
                <li key={e.id} className="grid grid-cols-[6rem_1fr] gap-3 border-b rule py-2 text-muted">
                  <span className="font-mono text-sm">{timeOf(e.start, h24)}</span>
                  <span>{e.title} · already on calendar</span>
                </li>
              ))}
            {rows.map((r, i) => (
              <li key={i} className="grid grid-cols-[6rem_1fr_auto] items-center gap-3 border-b rule py-2">
                {r.start ? (
                  <input
                    type="time"
                    className="field border-0 py-1 font-mono text-sm"
                    value={toLocalInput(r.start)}
                    onChange={(e) => {
                      const len = new Date(r.end!).getTime() - new Date(r.start!).getTime()
                      const start = withTime(r.start!, e.target.value)
                      editRow(i, { start, end: new Date(new Date(start).getTime() + len).toISOString() })
                    }}
                    aria-label={`Start of ${r.title}`}
                  />
                ) : (
                  <span className="font-mono text-sm text-warn">unplaced</span>
                )}
                <div>
                  <p>{r.title}</p>
                  {r.start && r.end && <p className="font-mono text-xs text-muted">{duration((new Date(r.end).getTime() - new Date(r.start).getTime()) / 60000)}{r.fixed ? ' · fixed' : ''}</p>}
                  {r.conflict && <p className="text-xs text-warn">{r.conflict}</p>}
                </div>
                {r.start && (
                  <label className="label flex items-center gap-2">
                    <input type="checkbox" checked={r.create_event} onChange={(e) => editRow(i, { create_event: e.target.checked })} />
                    calendar
                  </label>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-muted">Approving creates {rows.length} task(s) and {rows.filter((r) => r.create_event && r.start).length} calendar event(s). Nothing has been saved yet.</p>
          <div className="mt-6 flex gap-3">
            <button className="btn btn-ghost" onClick={() => setStage('items')}>
              Back
            </button>
            <button className="btn btn-primary" disabled={busy} onClick={approve}>
              {busy ? 'Saving…' : 'Approve plan'}
            </button>
          </div>
        </section>
      )}

      {stage === 'done' && result && (
        <section className="mt-6">
          <h1 className="display text-5xl">Planned.</h1>
          <p className="mt-4 text-lg font-light">
            {result.tasks} tasks added{result.events ? `, ${result.events} calendar events created` : ''}.
          </p>
          {result.errors.map((e) => (
            <p key={e} className="mt-2 text-sm text-warn">{e}</p>
          ))}
          <div className="mt-8 flex gap-3">
            <Link to="/" className="btn btn-primary">
              Back to board
            </Link>
            <button className="btn" onClick={() => (setText(''), setNote(''), setStage('input'))}>
              Plan more
            </button>
          </div>
        </section>
      )}
      {err && <p className="mt-4 text-sm text-danger" role="alert">{err}</p>}
    </div>
  )
}
