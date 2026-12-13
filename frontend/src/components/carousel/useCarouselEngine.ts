import { useCallback, useEffect, useRef, useState } from 'react'

export interface EngineOptions {
  ids: string[]
  durations: number[] // seconds, aligned with ids
  autoRotate: boolean
  resumeAfterSeconds: number
  storageKey?: string
}

export interface Engine {
  index: number
  /** User explicitly paused with the pause control. */
  paused: boolean
  /** Temporarily held because the user is interacting. */
  holding: boolean
  next: () => void
  prev: () => void
  goTo: (i: number) => void
  togglePause: () => void
  interact: () => void
  /** Start time (ms) and length (ms) of the current slide's dwell, for progress UI. */
  cycle: { startedAt: number; length: number } | null
}

function initialIndex(ids: string[], storageKey?: string) {
  if (!storageKey) return 0
  try {
    const id = sessionStorage.getItem(storageKey)
    const i = id ? ids.indexOf(id) : -1
    return i >= 0 ? i : 0
  } catch {
    return 0
  }
}

/**
 * Timing and navigation for the carousel. Rendering-agnostic so it can be tested alone.
 * Rotation stops while the user interacts, while paused, and while the tab is hidden.
 */
export function useCarouselEngine({ ids, durations, autoRotate, resumeAfterSeconds, storageKey }: EngineOptions): Engine {
  const [index, setIndex] = useState(() => initialIndex(ids, storageKey))
  const [paused, setPaused] = useState(false)
  const [holdUntil, setHoldUntil] = useState(0)
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.visibilityState === 'hidden')
  const [cycle, setCycle] = useState<Engine['cycle']>(null)
  const currentId = useRef(ids[index])
  const count = ids.length

  // Keep the same slide on screen when the list changes (reorder, profile switch).
  const key = ids.join('|')
  useEffect(() => {
    const i = ids.indexOf(currentId.current)
    setIndex(i >= 0 ? i : (prev) => Math.min(prev, Math.max(0, ids.length - 1)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    currentId.current = ids[index]
    if (storageKey && ids[index]) {
      try {
        sessionStorage.setItem(storageKey, ids[index])
      } catch {
        /* ignore */
      }
    }
  }, [index, ids, storageKey])

  useEffect(() => {
    const on = () => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  const goTo = useCallback((i: number) => setIndex(count ? ((i % count) + count) % count : 0), [count])
  const next = useCallback(() => setIndex((i) => (count ? (i + 1) % count : 0)), [count])
  const prev = useCallback(() => setIndex((i) => (count ? (i - 1 + count) % count : 0)), [count])
  const interact = useCallback(() => setHoldUntil(Date.now() + resumeAfterSeconds * 1000), [resumeAfterSeconds])
  const togglePause = useCallback(() => setPaused((p) => !p), [])

  const holding = holdUntil > Date.now()
  const running = autoRotate && !paused && !hidden && count > 1

  // Release the interaction hold.
  useEffect(() => {
    if (!holdUntil) return
    const t = setTimeout(() => setHoldUntil(0), Math.max(0, holdUntil - Date.now()))
    return () => clearTimeout(t)
  }, [holdUntil])

  // Dwell timer: restarts whenever the slide changes or rotation resumes. Depends on the
  // duration value, not the array, so callers needn't memoise.
  const dwell = (durations[index] ?? 15) * 1000
  useEffect(() => {
    if (!running || holding) {
      setCycle(null)
      return
    }
    setCycle({ startedAt: Date.now(), length: dwell })
    const t = setTimeout(next, dwell)
    return () => clearTimeout(t)
  }, [running, holding, index, dwell, next])

  return { index: Math.min(index, Math.max(0, count - 1)), paused, holding, next, prev, goTo, togglePause, interact, cycle }
}
