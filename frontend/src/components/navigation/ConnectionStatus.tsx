import { useEffect, useState } from 'react'
import { connected as initial, onLiveStatus } from '@/services/websocket/live'

/** Small dot: green when the live channel to the backend is up. */
export function ConnectionStatus() {
  const [up, setUp] = useState(initial)
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => onLiveStatus(setUp), [])
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  const label = !online ? 'Offline' : up ? 'Live' : 'Connecting'
  return (
    <span className="label hidden items-center gap-2 px-2 sm:flex" title={`Backend: ${label}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${up && online ? 'bg-green' : online ? 'bg-warn' : 'bg-danger'}`} />
      {label}
    </span>
  )
}
