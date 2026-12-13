import { useResource } from '@/hooks/useResource'
import { get, post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { FocusState } from './types'

export const useFocus = () => useResource('focus', () => get<FocusState>('/api/focus'), { refreshMs: 60_000 })

async function act(path: string, body?: unknown) {
  const s = await post<FocusState>(`/api/focus/${path}`, body)
  invalidate('focus', 'progress')
  return s
}

export const startFocus = (kind: 'focus' | 'break', taskId?: number | null) => act('start', { kind, task_id: taskId ?? null })
export const pauseFocus = () => act('pause')
export const resumeFocus = () => act('resume')
export const resetFocus = () => act('reset')

/** Remaining seconds, extrapolated locally between server reads so the timer ticks smoothly. */
export function remaining(s: FocusState, receivedAt: number, now: number) {
  const extra = s.state === 'running' ? Math.max(0, Math.floor((now - receivedAt) / 1000)) : 0
  return Math.max(0, s.planned_seconds - s.elapsed_seconds - extra)
}
