import { useResource } from '@/hooks/useResource'
import { del, get, post, put } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { Reminder, Upcoming } from './types'

export const useUpcoming = () => useResource('reminders', () => get<Upcoming>('/api/reminders/upcoming'), { refreshMs: 60_000 })
export const useReminderList = () => useResource('reminder-list', () => get<Reminder[]>('/api/reminders'), { topics: ['reminders'] })

export async function dismiss(id: number) {
  await post(`/api/reminders/events/${id}/dismiss`)
  invalidate('reminders')
}

export async function snooze(id: number, minutes = 10) {
  await post(`/api/reminders/events/${id}/snooze`, { minutes })
  invalidate('reminders')
}

export type ReminderInput = Omit<Reminder, 'id' | 'next_fire_at' | 'snoozed_until' | 'derived'>

export async function saveReminder(r: ReminderInput & { id?: number }) {
  const { id, ...body } = r
  await (id ? put(`/api/reminders/${id}`, body) : post('/api/reminders', body))
  invalidate('reminders')
}

export async function deleteReminder(id: number) {
  await del(`/api/reminders/${id}`)
  invalidate('reminders')
}

export const KIND_LABEL: Record<string, string> = {
  water: 'Water', meal: 'Meal', workout: 'Workout', task: 'Task', meeting: 'Meeting',
  deadline: 'Deadline', follow_up: 'Follow-up', custom: 'Reminder',
}
