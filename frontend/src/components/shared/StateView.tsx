import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Resource } from '@/hooks/useResource'

interface Props<T> {
  resource: Resource<T>
  /** True when data exists but has nothing to show. */
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  /** Custom handling for specific HTTP statuses (e.g. 409 "not configured"). */
  onStatus?: Partial<Record<number, ReactNode>>
  children: (data: T) => ReactNode
}

/**
 * Uniform loading / error / offline / empty handling so each slide only describes its
 * happy path. If cached data exists it is shown even when the latest refresh failed.
 */
export function StateView<T>({ resource, isEmpty, empty, onStatus, children }: Props<T>) {
  const { data, error, loading } = resource
  if (data === undefined) {
    if (loading) return <Quiet>Loading…</Quiet>
    if (error && onStatus?.[error.status]) return <>{onStatus[error.status]}</>
    if (error) {
      return (
        <Quiet>
          {error.status === 0 ? 'Server unreachable. Retrying in the background.' : error.message}
          <button className="btn mt-4 self-start" onClick={() => void resource.refresh()}>
            Retry
          </button>
        </Quiet>
      )
    }
    return <Quiet>No data</Quiet>
  }
  if (isEmpty?.(data)) return <>{empty ?? <Quiet>Nothing here yet.</Quiet>}</>
  return <>{children(data)}</>
}

export function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex h-full flex-col justify-end pb-4 text-lg font-light text-muted">{children}</div>
}

export function SetupHint({ title, body, to, cta }: { title: string; body: string; to: string; cta: string }) {
  return (
    <div className="flex h-full flex-col justify-end gap-3 pb-4">
      <p className="text-2xl font-light">{title}</p>
      <p className="max-w-md text-sm text-muted">{body}</p>
      <Link to={to} className="btn self-start">
        {cta}
      </Link>
    </div>
  )
}
