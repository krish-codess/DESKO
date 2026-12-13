import type { ReactNode } from 'react'

interface Props {
  label: string
  /** Small right-aligned meta, e.g. "Updated 2m ago" or a status. */
  meta?: ReactNode
  children: ReactNode
  footer?: ReactNode
  stale?: boolean
}

/** The editorial frame every slide sits in: mono label row, body, optional footer rule. */
export function SlideFrame({ label, meta, children, footer, stale }: Props) {
  return (
    <article className="flex h-full flex-col px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3 sm:px-10 sm:pt-8">
      <header className="flex items-baseline justify-between gap-4 border-b rule pb-3">
        <h2 className="label">{label}</h2>
        <div className="label flex items-center gap-2 normal-case tracking-normal">
          {stale && (
            <span className="text-warn" title="Showing saved data; the server could not be reached">
              offline copy
            </span>
          )}
          {meta}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden pt-5">{children}</div>
      {footer && <footer className="border-t rule pt-3">{footer}</footer>}
    </article>
  )
}
