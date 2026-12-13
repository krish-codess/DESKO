import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import CareerSlide from './CareerSlide'
import type { Application } from './types'

const app = (id: number, company: string, extra: Partial<Application> = {}): Application => ({
  id, external_id: null, company, role: 'Engineer', applied_on: null, status: 'applied', recruiter_name: '', recruiter_contact: '',
  interview_at: null, last_interaction_at: null, next_follow_up: null, notes: '', source: 'webhook', updated_at: new Date().toISOString(), ...extra,
})

describe('CareerSlide', () => {
  it('summarises pipeline from the external tracker', async () => {
    mockApi({
      '/api/career/summary': {
        total: 3, counts: { applied: 1, interview: 1, rejected: 1 }, pending_responses: 1,
        interviews: [app(2, 'Globex', { status: 'interview', interview_at: new Date(Date.now() + 86400e3).toISOString() })],
        follow_ups: [app(1, 'Initech', { next_follow_up: '2026-03-04' })],
        recent: [app(1, 'Initech'), app(3, 'Umbrella', { status: 'rejected' })],
      },
    })
    renderWith(<CareerSlide {...slideProps} />)
    expect(await screen.findByText('Globex')).toBeInTheDocument()
    expect(screen.getByText('2026-03-04')).toBeInTheDocument()
    expect(screen.getByText(/1 awaiting response/)).toBeInTheDocument()
  })

  it('invites connecting a tracker when empty', async () => {
    mockApi({ '/api/career/summary': { total: 0, counts: {}, pending_responses: 0, interviews: [], follow_ups: [], recent: [] } })
    renderWith(<CareerSlide {...slideProps} />)
    expect(await screen.findByText('Connect tracker')).toBeInTheDocument()
  })
})
