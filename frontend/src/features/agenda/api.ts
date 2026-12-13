import { useResource } from '@/hooks/useResource'
import { get } from '@/services/api/client'
import type { Agenda } from './types'

export const fetchAgenda = () => get<Agenda>('/api/agenda/today')

export const useAgenda = () => useResource('agenda', fetchAgenda, { topics: ['agenda', 'tasks'], refreshMs: 5 * 60_000 })
