import { useEffect, useState } from 'react'
import { useResource } from '@/hooks/useResource'
import { get } from '@/services/api/client'
import { onLive } from '@/services/websocket/live'
import type { Device, Telemetry } from './types'

export const useDevices = () => useResource('devices', () => get<Device[]>('/api/devices'), { refreshMs: 60_000 })

/** Device list merged with live telemetry frames pushed over the socket. */
export function useLiveDevices() {
  const res = useDevices()
  const [live, setLive] = useState<Record<number, Telemetry>>({})
  useEffect(
    () =>
      onLive((m) => {
        if (m.type === 'telemetry') setLive((l) => ({ ...l, [m.device_id]: m.metrics as Telemetry }))
      }),
    [],
  )
  const devices = res.data?.map((d) => (live[d.id] ? { ...d, latest: live[d.id], online: true } : d))
  return { ...res, devices }
}
