import { useResource } from '@/hooks/useResource'
import { get } from '@/services/api/client'
import type { Weather } from './types'

export const fetchWeather = () => get<Weather>('/api/weather')

export const useWeather = () => useResource('weather', fetchWeather, { topics: ['weather', 'settings'], refreshMs: 10 * 60_000 })
