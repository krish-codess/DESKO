export function SaveBar({ dirty, status, onSave }: { dirty: boolean; status: string; onSave: () => void }) {
  return (
    <div className="mt-6 flex items-center gap-4">
      <button className="btn btn-primary" disabled={!dirty} onClick={onSave}>
        Save
      </button>
      <span className="label normal-case tracking-normal" role="status">
        {status}
      </span>
    </div>
  )
}
