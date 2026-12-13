import { useEffect, useState } from 'react'

/** Current time, re-rendered every `intervalMs`, aligned to the interval boundary. */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const tick = () => {
      setNow(new Date())
      t = setTimeout(tick, intervalMs - (Date.now() % intervalMs))
    }
    t = setTimeout(tick, intervalMs - (Date.now() % intervalMs))
    return () => clearTimeout(t)
  }, [intervalMs])
  return now
}
