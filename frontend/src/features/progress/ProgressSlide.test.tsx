import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import ProgressSlide from './ProgressSlide'
import { summarise } from './api'
import type { Progress } from './types'

const p: Progress = {
  date: '2026-03-02', tasks: { done: 3, open: 2, incomplete: [] }, focus_minutes: 75,
  workout: { planned: true, done: true }, water: { ml: 1000, target_ml: 2000 }, protein: { g: 60, target_g: null }, meals: { eaten: 1, planned: 3 },
}

describe('ProgressSlide', () => {
  it('summarises without inventing targets', async () => {
    mockApi({ '/api/progress/today': p })
    renderWith(<ProgressSlide {...slideProps} />)
    expect(await screen.findByTestId('progress-summary')).toHaveTextContent('3 of 5 tasks · 75 min focused · workout done · 50% water')
    expect(screen.getByText('60 g')).toBeInTheDocument()
  })

  it('handles an empty day', () => {
    expect(summarise({ ...p, tasks: { done: 0, open: 0, incomplete: [] }, focus_minutes: 0, workout: { planned: false, done: false }, water: { ml: 0, target_ml: null } })).toBe(
      'No activity logged yet today.',
    )
  })
})
