import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import ActiveAppsSlide from './ActiveAppsSlide'

describe('ActiveAppsSlide', () => {
  it('explains privacy when tracking is disabled', async () => {
    mockApi({ '/api/devices/apps': { enabled: false, current: [], today: [] } })
    renderWith(<ActiveAppsSlide {...slideProps} />)
    expect(await screen.findByText('Application tracking is off.')).toBeInTheDocument()
  })

  it('shows current app and today totals', async () => {
    mockApi({
      '/api/devices/apps': {
        enabled: true,
        current: [{ device: 'ThinkPad', app: 'Code.exe', title: '', since: new Date().toISOString() }],
        today: [{ app: 'Code.exe', seconds: 5400 }, { app: 'chrome.exe', seconds: 1800 }],
      },
    })
    renderWith(<ActiveAppsSlide {...slideProps} />)
    expect(await screen.findAllByText('Code')).toHaveLength(2)
    expect(screen.getByText('1h 30m')).toBeInTheDocument()
  })
})
