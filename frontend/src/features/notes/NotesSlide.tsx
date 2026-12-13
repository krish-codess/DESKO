import { useState } from 'react'
import { SlideFrame } from '@/components/shared/SlideFrame'
import { StateView } from '@/components/shared/StateView'
import type { SlideProps } from '@/types/slide'
import { relative } from '@/utils/format'
import { addNote, noteToTask, useNotes } from './api'
import { useDictation } from './useDictation'

export default function NotesSlide({ onInteract, density }: SlideProps) {
  const res = useNotes()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const dict = useDictation((t) => setText((cur) => (cur ? `${cur} ${t}` : t)))

  const save = async () => {
    if (!text.trim()) return
    onInteract()
    setBusy(true)
    try {
      await addNote(text.trim())
      setText('')
      await res.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <SlideFrame label="Notes">
      <div className="flex h-full flex-col gap-4">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <input
            className="field text-lg"
            placeholder={dict.listening ? 'Listening…' : 'Capture a thought'}
            value={dict.interim ? `${text} ${dict.interim}` : text}
            onChange={(e) => setText(e.target.value)}
            onFocus={onInteract}
            aria-label="New note"
          />
          {dict.supported && (
            <button
              type="button"
              className={`btn h-10 min-h-0 w-10 shrink-0 px-0 ${dict.listening ? 'border-accent-2 text-accent-2' : ''}`}
              aria-label={dict.listening ? 'Stop dictation' : 'Dictate'}
              aria-pressed={dict.listening}
              onClick={() => (onInteract(), dict.listening ? dict.stop() : dict.start())}
            >
              ●
            </button>
          )}
          <button className="btn h-10 min-h-0 shrink-0" disabled={busy || !text.trim()}>
            Save
          </button>
        </form>
        {dict.error && <p className="text-sm text-warn">{dict.error}</p>}
        <StateView resource={res} isEmpty={(n) => n.length === 0} empty={<p className="text-muted">No notes yet.</p>}>
          {(notes) => (
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {notes.slice(0, density === 'dense' ? 12 : 7).map((n) => (
                <li key={n.id} className="group flex items-baseline gap-3 border-b rule py-2.5">
                  <span className="flex-1">{n.text}</span>
                  <span className="label shrink-0">{relative(n.created_at)}</span>
                  {n.task_id ? (
                    <span className="label shrink-0 text-green">task</span>
                  ) : (
                    <button className="label shrink-0 underline-offset-4 hover:text-fg hover:underline" onClick={() => (onInteract(), noteToTask(n.id).then(res.refresh))}>
                      → task
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </StateView>
      </div>
    </SlideFrame>
  )
}
