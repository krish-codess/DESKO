import { useResource } from '@/hooks/useResource'
import { get } from '@/services/api/client'
import type { Progress } from './types'

export const useProgress = () =>
  useResource('progress', () => get<Progress>('/api/progress/today'), {
    topics: ['progress', 'tasks', 'hydration', 'meals', 'workouts', 'focus'],
    refreshMs: 5 * 60_000,
  })

/** A one-line, non-conversational summary built from the numbers. */
export function summarise(p: Progress): string {
  const parts: string[] = []
  const total = p.tasks.done + p.tasks.open
  if (total) parts.push(`${p.tasks.done} of ${total} tasks`)
  if (p.focus_minutes) parts.push(`${p.focus_minutes} min focused`)
  if (p.workout.planned || p.workout.done) parts.push(p.workout.done ? 'workout done' : 'workout pending')
  if (p.water.target_ml) parts.push(`${Math.round((p.water.ml / p.water.target_ml) * 100)}% water`)
  return parts.length ? parts.join(' · ') : 'No activity logged yet today.'
}
