import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/services/api/client'
import { onLive } from '@/services/websocket/live'

export interface Resource<T> {
  data: T | undefined
  error: ApiError | null
  loading: boolean
  /** Data is from the offline cache or the last refresh failed. */
  stale: boolean
  updatedAt: number | null
  refresh: () => Promise<void>
}

interface Options {
  /** Live-invalidation topics that should trigger a refetch. Defaults to [key]. */
  topics?: string[]
  /** Background refresh interval, ms. */
  refreshMs?: number
  enabled?: boolean
}

const CACHE = 'deskos.cache.'

function readCache<T>(key: string): { data: T; at: number } | null {
  try {
    const raw = localStorage.getItem(CACHE + key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function writeCache(key: string, data: unknown) {
  try {
    localStorage.setItem(CACHE + key, JSON.stringify({ data, at: Date.now() }))
  } catch {
    /* quota or private mode — the cache is a convenience only */
  }
}
export function clearResourceCache() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}

/**
 * Fetch + offline cache + live invalidation. Each feature module owns its own resources;
 * there is no global store holding every slide's data.
 */
export function useResource<T>(key: string, fetcher: () => Promise<T>, opts: Options = {}): Resource<T> {
  const { topics, refreshMs, enabled = true } = opts
  const cached = useRef(readCache<T>(key))
  const [data, setData] = useState<T | undefined>(cached.current?.data)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(enabled && !cached.current)
  const [stale, setStale] = useState(!!cached.current)
  const [updatedAt, setUpdatedAt] = useState<number | null>(cached.current?.at ?? null)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const inflight = useRef(false)

  const refresh = useCallback(async () => {
    if (inflight.current) return
    inflight.current = true
    try {
      const d = await fetcherRef.current()
      setData(d)
      setError(null)
      setStale(false)
      setUpdatedAt(Date.now())
      writeCache(key, d)
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)))
      setStale(true)
    } finally {
      inflight.current = false
      setLoading(false)
    }
  }, [key])

  useEffect(() => {
    if (!enabled) return
    void refresh()
    const wanted = topics ?? [key]
    const off = onLive((m) => {
      if (m.type === 'invalidate' && (m.resource === '*' || wanted.includes(m.resource))) void refresh()
    })
    const onFocus = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onFocus)
    const t = refreshMs ? setInterval(() => document.visibilityState === 'visible' && refresh(), refreshMs) : undefined
    return () => {
      off()
      document.removeEventListener('visibilitychange', onFocus)
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, refreshMs, (topics ?? []).join(',')])

  return { data, error, loading, stale, updatedAt, refresh }
}
