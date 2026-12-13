import { useResource } from '@/hooks/useResource'
import { del, get, patch, post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { Task, TaskSummary } from './types'

export const fetchToday = () => get<TaskSummary>('/api/tasks/today')

export const useTodayTasks = () => useResource('tasks', fetchToday, { refreshMs: 5 * 60_000 })

export async function setCompleted(id: number, completed: boolean) {
  await patch<Task>(`/api/tasks/${id}`, { completed })
  invalidate('tasks', 'progress')
}

export async function createTask(input: { title: string; priority?: number; due_at?: string | null }) {
  const t = await post<Task>('/api/tasks', input)
  invalidate('tasks')
  return t
}

export async function deleteTask(id: number) {
  await del(`/api/tasks/${id}`)
  invalidate('tasks')
}
