import { useResource } from '@/hooks/useResource'
import { del, get, post, put } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { WorkoutPlan, WorkoutToday } from './types'

export const useWorkoutToday = () => useResource('workouts', () => get<WorkoutToday>('/api/workouts/today'))
export const usePlans = () => useResource('workout-plans', () => get<WorkoutPlan[]>('/api/workouts/plans'), { topics: ['workouts'] })

export async function completeWorkout(planId: number | null) {
  await post('/api/workouts/complete', { plan_id: planId })
  invalidate('workouts', 'progress')
}

export async function undoWorkout(logId: number) {
  await del(`/api/workouts/logs/${logId}`)
  invalidate('workouts', 'progress')
}

export async function savePlan(plan: Omit<WorkoutPlan, 'id'> & { id?: number }) {
  const { id, ...body } = plan
  await (id ? put(`/api/workouts/plans/${id}`, body) : post('/api/workouts/plans', body))
  invalidate('workouts')
}

export async function deletePlan(id: number) {
  await del(`/api/workouts/plans/${id}`)
  invalidate('workouts')
}
