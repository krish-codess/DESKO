import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWith, slideProps } from '@/test/render'
import LaptopHealthSlide from './LaptopHealthSlide'
import type { Device } from './types'

const dev = (latest: Device['latest']): Device => ({
  id: 1, name: 'ThinkPad', online: true, paused: false, created_at: '', last_seen_at: new Date().toISOString(), latest,
})

describe('LaptopHealthSlide', () => {
  it('shows reported metrics and marks unavailable ones honestly', async () => {
    mockApi({
      '/api/devices': [dev({
        at: new Date().toISOString(), uptime_s: 90000,
        cpu: { percent: 37, cores: 8, freq_mhz: null, temp_c: null },
        memory: { percent: 61, used: 8e9, total: 16e9 }, gpus: [],
        disks: [{ mount: 'C:\\', percent: 70, used: 3e11, total: 5e11 }],
        network: { sent_bps: 1024, recv_bps: 2048, connected: true }, battery: null,
      })],
    })
    renderWith(<LaptopHealthSlide {...slideProps} />)
    expect(await screen.findByText('37%')).toBeInTheDocument()
    expect(screen.getByText('temp n/a')).toBeInTheDocument()
    expect(screen.getByText('not reported by this hardware')).toBeInTheDocument()
    expect(screen.getByText('No battery')).toBeInTheDocument()
    expect(screen.getByText('Live')).toBeInTheDocument()
  })

  it('invites pairing when no device exists', async () => {
    mockApi({ '/api/devices': [] })
    renderWith(<LaptopHealthSlide {...slideProps} />)
    expect(await screen.findByText('Pair a laptop')).toBeInTheDocument()
  })
})
