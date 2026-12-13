import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import FocusSlide from './FocusSlide'
import { remaining } from './api'
import type { FocusState } from './types'

const base: FocusState = {
  id: null, kind: 'focus', state: 'idle', planned_seconds: 0, elapsed_seconds: 0, task_title: null, task_id: null,
  server_time: new Date().toISOString(), completed_today: 2, focus_seconds_today: 3000, focus_minutes: 25, break_minutes: 5,
}

describe('FocusSlide', () => {
  it('starts a session', async () => {
    const calls = mockApi({
      '/api/focus': base,
      '/api/tasks/today': { tasks: [], completed_today: 0, pending: 0, overdue: 0 },
      'POST /api/focus/start': { ...base, state: 'running', planned_seconds: 1500 },
    })
    renderWith(<FocusSlide {...slideProps} />)
    expect(await screen.findByTestId('focus-remaining')).toHaveTextContent('25:00')
    expect(screen.getByText('2 sessions · 50m')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Start 25 min focus'))
    await waitFor(() => expect(calls.some((c) => c.path === '/api/focus/start')).toBe(true))
  })

  it('shows pause control while running', async () => {
    mockApi({ '/api/focus': { ...base, state: 'running', planned_seconds: 1500, elapsed_seconds: 300 }, '/api/tasks/today': 500 })
    renderWith(<FocusSlide {...slideProps} />)
    expect(await screen.findByText('Pause')).toBeInTheDocument()
    expect(screen.getByTestId('focus-remaining')).toHaveTextContent('20:00')
  })

  it('extrapolates remaining time locally only while running', () => {
    const running = { ...base, state: 'running' as const, planned_seconds: 600, elapsed_seconds: 100 }
    expect(remaining(running, 0, 30_000)).toBe(470)
    expect(remaining({ ...running, state: 'paused' }, 0, 30_000)).toBe(500)
    expect(remaining(running, 0, 10_000_000)).toBe(0)
  })
})
