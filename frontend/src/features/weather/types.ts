export interface DayForecast {
  date: string
  high: number
  low: number
  condition: string
  rain_probability: number | null
}

export interface Weather {
  location: string
  temperature: number
  feels_like: number | null
  condition: string
  code: number
  is_day: boolean
  high: number
  low: number
  rain_probability: number | null
  wind: number | null
  units: 'metric' | 'imperial'
  days: DayForecast[]
  provider: string
  fetched_at: number
}
