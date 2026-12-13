import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import TasksSlide from './TasksSlide'
import type { TaskSummary } from './types'

const task = (id: number, title: string, extra = {}) => ({
  id, title, notes: '', priority: 2, due_at: null, scheduled_start: null, duration_min: null, is_today: true,
  completed_at: null, created_at: new Date().toISOString(), overdue: false, ...extra,
})

describe('TasksSlide', () => {
  it('lists tasks, flags overdue and completes on tap', async () => {
    const summary: TaskSummary = {
      tasks: [task(1, 'Finish assignment', { priority: 1, overdue: true, due_at: new Date(Date.now() - 3600e3).toISOString() }), task(2, 'Email Sam')] as never,
      completed_today: 0, pending: 2, overdue: 1,
    }
    const calls = mockApi({ '/api/tasks/today': summary, 'PATCH /api/tasks/1': task(1, 'x') })
    renderWith(<TasksSlide {...slideProps} />)
    expect(await screen.findByText('1 overdue')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Complete Finish assignment' }))
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true))
    const body = JSON.parse(String(calls.find((c) => c.init?.method === 'PATCH')!.init!.body))
    expect(body).toEqual({ completed: true })
  })

  it('shows an empty state', async () => {
    mockApi({ '/api/tasks/today': { tasks: [], completed_today: 0, pending: 0, overdue: 0 } })
    renderWith(<TasksSlide {...slideProps} />)
    expect(await screen.findByText('A clear list.')).toBeInTheDocument()
  })
})
