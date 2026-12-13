import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import NutritionSlide from './NutritionSlide'
import type { MealsToday } from './types'

const base: MealsToday = { meals: [], protein_target_g: null, protein_g: 0, track_calories: false, calorie_target: null, calories: null, dietary_notes: '' }

describe('NutritionSlide', () => {
  it('does not invent targets the user has not set', async () => {
    mockApi({ '/api/meals/today': base })
    renderWith(<NutritionSlide {...slideProps} />)
    expect(await screen.findByText('No target set')).toBeInTheDocument()
    expect(screen.queryByText('Calories')).not.toBeInTheDocument()
  })

  it('tracks protein and marks meals eaten', async () => {
    const calls = mockApi({
      '/api/meals/today': { ...base, protein_target_g: 120, protein_g: 30, meals: [{ id: 5, name: 'Lentil bowl', planned_time: '13:00', protein_g: 25, calories: null, eaten_at: null, day: '' }] },
      'PATCH /api/meals/5': {},
    })
    renderWith(<NutritionSlide {...slideProps} />)
    expect(await screen.findByText('Lentil bowl')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark eaten Lentil bowl' }))
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true))
  })
})
