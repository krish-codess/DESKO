import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Carousel } from '@/components/carousel/Carousel'
import { ReminderToaster } from '@/components/layout/ReminderToaster'
import { useWakeLock } from '@/hooks/useWakeLock'

/**
 * Desk Mode: full-screen carousel for a dedicated phone. Controls fade until touched; the screen
 * is kept awake where the Wake Lock API is available.
 */
export default function Desk() {
  const nav = useNavigate()
  const wake = useWakeLock(true)
  const [chrome, setChrome] = useState(true)
  const hideTimer = useRef<number>(undefined)

  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => {
      /* needs a user gesture on some browsers; the enter button below retries */
    })
    const t = setTimeout(() => setChrome(false), 4000)
    return () => clearTimeout(t)
  }, [])

  const exit = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
    nav('/')
  }

  const reveal = () => {
    setChrome(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setChrome(false), 5000)
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden" onPointerDown={reveal}>
      <Carousel chromeless />
      <div
        className={`absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex items-center gap-2 transition-opacity duration-500 ${chrome ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <span className="label hidden sm:inline" title="Screen wake lock">
          {wake === 'active' ? 'screen kept on' : wake === 'unsupported' ? 'wake lock unavailable' : ''}
        </span>
        {!document.fullscreenElement && (
          <button className="btn h-9 min-h-0 bg-bg px-3" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
            Full screen
          </button>
        )}
        <button className="btn h-9 min-h-0 bg-bg px-3" onClick={exit}>
          Exit desk mode
        </button>
      </div>
      <ReminderToaster />
    </div>
  )
}
