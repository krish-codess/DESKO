import { useEffect, useState } from 'react'
import { get, post } from '@/services/api/client'

function b64ToBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

/**
 * Subscribes this browser to Web Push. Honest about limits: needs HTTPS, an installed PWA on
 * iOS, server VAPID keys, and the OS may still delay or drop notifications.
 */
export function PushToggle() {
  const [state, setState] = useState<'checking' | 'unsupported' | 'server-off' | 'off' | 'on' | 'denied'>('checking')
  const [key, setKey] = useState<string | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && window.isSecureContext
    if (!supported) return setState('unsupported')
    get<{ enabled: boolean; public_key: string | null }>('/api/push/key')
      .then(async (r) => {
        if (!r.enabled || !r.public_key) return setState('server-off')
        setKey(r.public_key)
        if (Notification.permission === 'denied') return setState('denied')
        const reg = await navigator.serviceWorker.ready
        setState((await reg.pushManager.getSubscription()) ? 'on' : 'off')
      })
      .catch(() => setState('server-off'))
  }, [])

  const enable = async () => {
    setErr('')
    try {
      if ((await Notification.requestPermission()) !== 'granted') return setState('denied')
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key!) })
      await post('/api/push/subscribe', sub.toJSON())
      setState('on')
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const disable = async () => {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await post('/api/push/unsubscribe', sub.toJSON()).catch(() => {})
      await sub.unsubscribe()
    }
    setState('off')
  }

  const note = {
    checking: '',
    unsupported: 'This browser cannot receive push notifications (needs HTTPS and a supporting browser). In-app reminders still appear while DESKOS is open.',
    'server-off': 'Push is not configured on this server (VAPID keys). In-app reminders still appear while DESKOS is open.',
    denied: 'Notifications are blocked for this site in browser settings.',
    off: 'Get reminders as system notifications on this device. Delivery depends on the OS and battery settings.',
    on: 'This device receives reminder notifications.',
  }[state]

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b rule pb-4">
      <p className="max-w-md text-sm text-muted">{note}</p>
      {state === 'off' && <button className="btn" onClick={enable}>Enable notifications</button>}
      {state === 'on' && <button className="btn" onClick={disable}>Turn off on this device</button>}
      {err && <p className="w-full text-sm text-danger">{err}</p>}
    </div>
  )
}
