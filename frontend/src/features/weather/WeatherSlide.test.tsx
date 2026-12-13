import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import WeatherSlide from './WeatherSlide'
import type { Weather } from './types'

const W: Weather = {
  location: 'Pune, India', temperature: 27.4, feels_like: 29, condition: 'Partly cloudy', code: 2, is_day: true,
  high: 31, low: 21, rain_probability: 40, wind: 12, units: 'metric', provider: 'open-meteo',
  fetched_at: Date.now() / 1000, days: [{ date: '2026-03-03', high: 30, low: 20, condition: 'Rain', rain_probability: 80 }],
}

describe('WeatherSlide', () => {
  it('shows conditions', async () => {
    mockApi({ '/api/weather': W })
    renderWith(<WeatherSlide {...slideProps} />)
    expect(await screen.findByTestId('temperature')).toHaveTextContent('27°')
    expect(screen.getByText('Partly cloudy')).toBeInTheDocument()
    expect(screen.getByText('40%')).toBeInTheDocument()
  })

  it('asks for a location when none is configured', async () => {
    mockApi({ '/api/weather': 409 })
    renderWith(<WeatherSlide {...slideProps} />)
    expect(await screen.findByText('Set location')).toBeInTheDocument()
  })

  it('shows cached data marked offline when the server is unreachable', async () => {
    localStorage.setItem('deskos.cache.weather', JSON.stringify({ data: W, at: Date.now() }))
    mockApi({ '/api/weather': Error })
    renderWith(<WeatherSlide {...slideProps} />)
    expect(screen.getByTestId('temperature')).toHaveTextContent('27°')
    expect(await screen.findByText('offline copy')).toBeInTheDocument()
  })
})
