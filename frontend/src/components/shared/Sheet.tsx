import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

/** Bottom sheet on phones, centred panel on wide screens. Uses the native <dialog> for focus + Esc. */
export function Sheet({ open, onClose, title, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal?.()
    if (!open && d.open) d.close?.()
  }, [open])
  if (!open) return null
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-black/50 sm:m-auto sm:max-w-xl"
      aria-label={title}
    >
      <div className="max-h-[85dvh] overflow-y-auto rounded-t-2xl border border-line bg-surface p-6 text-fg sm:rounded-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="label">{title}</h2>
          <button className="btn btn-ghost h-9 min-h-0 px-3" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
