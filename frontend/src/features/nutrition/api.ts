import { useResource } from '@/hooks/useResource'
import { del, get, patch, post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { Meal, MealsToday } from './types'

export const useMeals = () => useResource('meals', () => get<MealsToday>('/api/meals/today'), { topics: ['meals', 'settings'] })

export async function setEaten(id: number, eaten: boolean) {
  await patch<Meal>(`/api/meals/${id}`, { eaten })
  invalidate('meals', 'progress')
}

export async function addMeal(m: { name: string; planned_time?: string; protein_g?: number | null; calories?: number | null }) {
  await post('/api/meals', m)
  invalidate('meals')
}

export async function removeMeal(id: number) {
  await del(`/api/meals/${id}`)
  invalidate('meals')
}

export async function repeatYesterday() {
  await post('/api/meals/repeat-yesterday')
  invalidate('meals')
}
