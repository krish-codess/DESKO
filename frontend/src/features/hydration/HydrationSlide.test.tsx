import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import HydrationSlide from './HydrationSlide'

describe('HydrationSlide', () => {
  it('shows progress and quick-adds the configured step', async () => {
    const calls = mockApi({
      '/api/hydration/today': { target_ml: 2500, consumed_ml: 1250, remaining_ml: 1250, step_ml: 300, entries: [], history: [{ date: '2026-03-02', ml: 1250 }] },
      'POST /api/hydration': { id: 9 },
    })
    renderWith(<HydrationSlide {...slideProps} />)
    expect(await screen.findByTestId('water-consumed')).toHaveTextContent('1.25 L')
    expect(screen.getByText('1.25 L to go')).toBeInTheDocument()
    fireEvent.click(screen.getByText('+ 300 ml'))
    await waitFor(() => expect(calls.find((c) => c.init?.method === 'POST')?.init?.body).toBe('{"amount_ml":300}'))
  })

  it('works without a target', async () => {
    mockApi({ '/api/hydration/today': { target_ml: null, consumed_ml: 0, remaining_ml: null, step_ml: 250, entries: [], history: [] } })
    renderWith(<HydrationSlide {...slideProps} />)
    expect(await screen.findByText('no target set')).toBeInTheDocument()
  })
})
