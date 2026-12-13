import { useResource } from '@/hooks/useResource'
import { del, get, post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { Hydration } from './types'

export const useHydration = () => useResource('hydration', () => get<Hydration>('/api/hydration/today'), { topics: ['hydration', 'settings'] })

export async function addWater(amount_ml: number) {
  await post('/api/hydration', { amount_ml })
  invalidate('hydration', 'progress')
}

export async function undoWater(id: number) {
  await del(`/api/hydration/${id}`)
  invalidate('hydration', 'progress')
}
