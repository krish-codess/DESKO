import { post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { CalendarEvent } from '@/features/agenda/types'

export interface ParsedItem {
  title: string
  duration_min: number
  priority: number
  fixed_time: string | null
  deadline: string | null
}

export interface Placed {
  title: string
  start: string | null
  end: string | null
  priority: number
  fixed: boolean
  conflict: string
}

export interface Proposal {
  proposal: Placed[]
  existing: CalendarEvent[]
  window: { start: string; end: string }
  warnings: { provider: string; message: string }[]
  free_minutes: number
}

export const parsePlan = (text: string) =>
  post<{ items: ParsedItem[]; source: 'ai' | 'rules'; warning: string | null }>('/api/planning/parse', { text })

export const proposePlan = (items: ParsedItem[]) => post<Proposal>('/api/planning/propose', { items })

export interface ApprovedItem {
  title: string
  start: string | null
  end: string | null
  priority: number
  create_event: boolean
}

export async function approvePlan(items: ApprovedItem[]) {
  const r = await post<{ tasks: number; events: number; errors: string[] }>('/api/planning/approve', { items })
  invalidate('tasks', 'agenda', 'progress')
  return r
}
