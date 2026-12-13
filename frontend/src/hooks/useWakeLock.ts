import { useEffect, useState } from 'react'

type Sentinel = { release: () => Promise<void>; addEventListener: (t: 'release', f: () => void) => void }

/**
 * Keeps the screen on while `enabled`. Requires a secure context (HTTPS or localhost) and a
 * supporting browser; returns 'unsupported' otherwise so the UI can say so honestly.
 */
export function useWakeLock(enabled: boolean): 'active' | 'inactive' | 'unsupported' {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator && window.isSecureContext
  const [state, setState] = useState<'active' | 'inactive'>('inactive')

  useEffect(() => {
    if (!enabled || !supported) return
    let lock: Sentinel | null = null
    let cancelled = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await (navigator as unknown as { wakeLock: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock.request('screen')
        if (cancelled) return void lock.release()
        setState('active')
        lock.addEventListener('release', () => setState('inactive'))
      } catch {
        setState('inactive') // e.g. battery saver
      }
    }
    void acquire()
    // The lock is dropped whenever the page is hidden; take it again on return.
    const onVis = () => document.visibilityState === 'visible' && void acquire()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release()
    }
  }, [enabled, supported])

  return supported ? state : 'unsupported'
}
