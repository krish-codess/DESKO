export type ReminderKind = 'water' | 'meal' | 'workout' | 'task' | 'meeting' | 'deadline' | 'follow_up' | 'custom'

export interface Reminder {
  id: number
  kind: ReminderKind
  title: string
  body: string
  time_of_day: string
  weekdays: number[]
  every_minutes: number | null
  window_start: string
  window_end: string
  fire_at: string | null
  next_fire_at: string | null
  snoozed_until: string | null
  enabled: boolean
  sound: boolean
  derived: boolean
}

export interface ReminderEvent {
  id: number
  kind: ReminderKind
  title: string
  body: string
  fired_at: string
  status: 'pending' | 'dismissed' | 'snoozed'
  acted_at: string | null
}

export interface Upcoming {
  upcoming: Reminder[]
  pending: ReminderEvent[]
}
