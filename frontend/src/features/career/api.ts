import { useResource } from '@/hooks/useResource'
import { del, get, patch, post } from '@/services/api/client'
import { invalidate } from '@/services/websocket/live'
import type { Application, CareerSummary } from './types'

export const useCareerSummary = () => useResource('career', () => get<CareerSummary>('/api/career/summary'), { refreshMs: 10 * 60_000 })
export const useApplications = () => useResource('career-list', () => get<Application[]>('/api/career'), { topics: ['career'] })

export async function saveApplication(a: Partial<Application> & { company: string; role: string }) {
  const { id, ...body } = a
  await (id ? patch(`/api/career/${id}`, body) : post('/api/career', body))
  invalidate('career')
}

export async function removeApplication(id: number) {
  await del(`/api/career/${id}`)
  invalidate('career')
}

export const STATUS_TONE: Record<string, string> = {
  interview: 'text-accent',
  offer: 'text-green',
  shortlisted: 'text-blue',
  rejected: 'text-muted line-through',
  withdrawn: 'text-muted',
  ghosted: 'text-muted',
}
