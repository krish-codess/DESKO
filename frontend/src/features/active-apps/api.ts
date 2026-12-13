import { useResource } from '@/hooks/useResource'
import { get } from '@/services/api/client'
import type { ActiveApps } from './types'

export const useActiveApps = () =>
  useResource('apps', () => get<ActiveApps>('/api/devices/apps'), { topics: ['apps', 'devices', 'settings'], refreshMs: 20_000 })

export const appLabel = (exe: string) => exe.replace(/\.exe$/i, '')
