import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import AgendaSlide from './AgendaSlide'
import type { Agenda } from './types'

const inMin = (m: number) => new Date(Date.now() + m * 60000).toISOString()

describe('AgendaSlide', () => {
  it('shows the next event and free time', async () => {
    const agenda: Agenda = {
      events: [{ id: 'local:1', title: 'Design review', start: inMin(45), end: inMin(105), all_day: false, location: 'Room 2', calendar: 'DESKOS', provider: 'local' }],
      free: [{ start: inMin(-5), end: inMin(45) }],
      warnings: [],
      google_connected: true,
    }
    mockApi({ '/api/agenda/today': agenda })
    renderWith(<AgendaSlide {...slideProps} />)
    expect(await screen.findAllByText('Design review')).toHaveLength(2)
    expect(screen.getByText(/Next · in 4[45]m/)).toBeInTheDocument()
    expect(screen.getByText(/Free until/)).toBeInTheDocument()
  })

  it('prompts reconnect when Google access was revoked', async () => {
    mockApi({
      '/api/agenda/today': {
        events: [], free: [], google_connected: false,
        warnings: [{ provider: 'google', message: 'Google Calendar needs to be reconnected.', needs_reconnect: true }],
      },
    })
    renderWith(<AgendaSlide {...slideProps} />)
    expect(await screen.findByText('Reconnect')).toBeInTheDocument()
    expect(screen.getByText('Nothing else scheduled.')).toBeInTheDocument()
  })
})
