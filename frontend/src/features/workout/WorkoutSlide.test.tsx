import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import WorkoutSlide from './WorkoutSlide'

const plan = { id: 3, name: 'Upper body', weekdays: [], est_minutes: 50, exercises: [{ name: 'Bench press', sets: 4, reps: '8', minutes: null }] }

describe('WorkoutSlide', () => {
  it('shows plan and marks complete', async () => {
    const calls = mockApi({
      '/api/workouts/today': { plan, completed: false, log_id: null, this_week: 2, history: [] },
      'POST /api/workouts/complete': { id: 1 },
    })
    renderWith(<WorkoutSlide {...slideProps} />)
    expect(await screen.findByText('Upper body')).toBeInTheDocument()
    expect(screen.getByText('4 × 8')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Mark done'))
    await waitFor(() => expect(calls.find((c) => c.path === '/api/workouts/complete')?.init?.body).toBe('{"plan_id":3}'))
  })

  it('prompts to plan when nothing is scheduled', async () => {
    mockApi({ '/api/workouts/today': { plan: null, completed: false, log_id: null, this_week: 0, history: [] } })
    renderWith(<WorkoutSlide {...slideProps} />)
    expect(await screen.findByText('Plan workouts')).toBeInTheDocument()
  })
})
