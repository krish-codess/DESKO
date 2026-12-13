import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import RemindersSlide from './RemindersSlide'

describe('RemindersSlide', () => {
  it('snoozes a pending reminder', async () => {
    const calls = mockApi({
      '/api/reminders/upcoming': {
        pending: [{ id: 4, kind: 'water', title: 'Drink water', body: '', fired_at: new Date().toISOString(), status: 'pending', acted_at: null }],
        upcoming: [{ id: 1, kind: 'meeting', title: 'Standup', next_fire_at: new Date(Date.now() + 3600e3).toISOString() }],
      },
      'POST /api/reminders/events/4/snooze': {},
    })
    renderWith(<RemindersSlide {...slideProps} />)
    expect(await screen.findByText('Drink water')).toBeInTheDocument()
    expect(screen.getByText('Standup')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Snooze 10m'))
    await waitFor(() => expect(calls.find((c) => c.path.endsWith('/snooze'))?.init?.body).toBe('{"minutes":10}'))
  })

  it('is calm when nothing is due', async () => {
    mockApi({ '/api/reminders/upcoming': { pending: [], upcoming: [] } })
    renderWith(<RemindersSlide {...slideProps} />)
    expect(await screen.findByText('Nothing due.')).toBeInTheDocument()
  })
})
