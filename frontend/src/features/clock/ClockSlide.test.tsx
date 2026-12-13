import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@/config/defaults'
import { mockApi, renderWith, slideProps } from '@/test/render'
import ClockSlide from './ClockSlide'

describe('ClockSlide', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 2, 15, 7, 9))
    mockApi({ '/api/auth/me': { id: 1, email: 'u@x.y', display_name: 'Sam Lee', timezone: 'UTC', onboarded: true } })
  })
  afterEach(() => vi.useRealTimers())

  it('renders 24h time with greeting and name', () => {
    renderWith(<ClockSlide {...slideProps} />)
    expect(screen.getByTestId('clock-time')).toHaveTextContent('15:07')
    expect(screen.getByText(/Good afternoon, Sam\./)).toBeInTheDocument()
  })

  it('renders 12h time with seconds', () => {
    renderWith(<ClockSlide {...slideProps} />, {
      preferences: { ...DEFAULT_SETTINGS.preferences, clock_24h: false, show_seconds: true },
    })
    expect(screen.getByTestId('clock-time')).toHaveTextContent('3:07:09')
    expect(screen.getByText('PM')).toBeInTheDocument()
  })
})
