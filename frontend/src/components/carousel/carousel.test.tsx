import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StaticSettings } from '@/app/providers/SettingsProvider'
import { DEFAULT_SETTINGS } from '@/config/defaults'
import type { DisplayConfig } from '@/types/settings'
import { defineSlide, type SlideDefinition } from '@/types/slide'
import { Carousel } from './Carousel'
import { buildRegistry, registry as realRegistry } from './registry'
import { resolveSlides } from './resolveSlides'
import { useCarouselEngine } from './useCarouselEngine'

const fake = (id: string, extra: Partial<SlideDefinition> = {}) =>
  defineSlide({
    id,
    title: id.toUpperCase(),
    description: '',
    load: async () => ({ default: () => <p>slide {id}</p> }),
    defaultDuration: 10,
    profiles: ['ambient'],
    priority: 0,
    ...extra,
  })

const display = (p: Partial<DisplayConfig> = {}): DisplayConfig => ({ ...DEFAULT_SETTINGS.display, ...p })

describe('slide registry', () => {
  it('discovers all 14 core feature slides', () => {
    const ids = [...realRegistry.keys()]
    for (const id of ['clock', 'weather', 'agenda', 'tasks', 'focus', 'laptop-health', 'active-apps', 'workout',
      'nutrition', 'hydration', 'career', 'reminders', 'progress', 'notes']) {
      expect(ids).toContain(id)
    }
  })

  it('rejects duplicate and malformed ids', () => {
    expect(() => buildRegistry([fake('a'), fake('a')])).toThrow(/Duplicate/)
    expect(() => buildRegistry([fake('Bad Id')])).toThrow(/Invalid/)
  })
})

describe('resolveSlides', () => {
  const reg = buildRegistry([fake('a', { priority: 1 }), fake('b', { priority: 2 }), fake('c', { priority: 3, profiles: ['focus'] })])
  const noon = new Date(2026, 2, 2, 12, 0)

  it('defaults to registry slides supporting the profile', () => {
    expect(resolveSlides(reg, display(), noon).slides.map((s) => s.def.id)).toEqual(['a', 'b'])
  })

  it('applies stored order, durations and hidden slides, appending newly added slides', () => {
    const d = display({ profiles: { ambient: { density: 'dense', slides: [{ id: 'b', enabled: true, duration: 5 }, { id: 'a', enabled: false, duration: 9 }, { id: 'gone', enabled: true, duration: 9 }] } } })
    const r = resolveSlides(reg, d, noon)
    expect(r.slides.map((s) => [s.def.id, s.duration])).toEqual([['b', 5]])
    expect(r.density).toBe('dense')
    const withNew = buildRegistry([...reg.values(), fake('z', { priority: 9 })])
    expect(resolveSlides(withNew, d, noon).slides.map((s) => s.def.id)).toEqual(['b', 'z'])
  })

  it('switches profile by time-of-day schedule, including windows past midnight', () => {
    const d = display({ schedule: [{ start: '22:00', end: '06:00', profile: 'focus' }] })
    expect(resolveSlides(reg, d, new Date(2026, 2, 2, 23, 0)).profile).toBe('focus')
    expect(resolveSlides(reg, d, new Date(2026, 2, 2, 5, 0)).slides.map((s) => s.def.id)).toEqual(['c'])
    expect(resolveSlides(reg, d, noon).profile).toBe('ambient')
  })

  it('respects slide time-of-day windows and never resolves to nothing', () => {
    const r2 = buildRegistry([fake('m', { timeOfDay: { start: '05:00', end: '11:00' } })])
    expect(resolveSlides(r2, display(), noon).slides.map((s) => s.def.id)).toEqual(['m']) // fallback
    const r3 = buildRegistry([fake('m', { timeOfDay: { start: '05:00', end: '11:00' } }), fake('n', { priority: 5 })])
    expect(resolveSlides(r3, display(), noon).slides.map((s) => s.def.id)).toEqual(['n'])
  })
})

describe('useCarouselEngine', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const opts = { ids: ['a', 'b', 'c'], durations: [5, 5, 5], autoRotate: true, resumeAfterSeconds: 20 }

  it('auto-rotates by per-slide duration and wraps', () => {
    const { result } = renderHook(() => useCarouselEngine({ ...opts, durations: [5, 2, 5] }))
    expect(result.current.index).toBe(0)
    act(() => void vi.advanceTimersByTime(5000))
    expect(result.current.index).toBe(1)
    act(() => void vi.advanceTimersByTime(2000))
    expect(result.current.index).toBe(2)
    act(() => void vi.advanceTimersByTime(5000))
    expect(result.current.index).toBe(0)
  })

  it('manual navigation wraps both ways', () => {
    const { result } = renderHook(() => useCarouselEngine({ ...opts, autoRotate: false }))
    act(() => result.current.prev())
    expect(result.current.index).toBe(2)
    act(() => result.current.next())
    expect(result.current.index).toBe(0)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(result.current.index).toBe(0) // auto-rotate disabled
  })

  it('pauses and resumes', () => {
    const { result } = renderHook(() => useCarouselEngine(opts))
    act(() => result.current.togglePause())
    act(() => void vi.advanceTimersByTime(30_000))
    expect(result.current.index).toBe(0)
    act(() => result.current.togglePause())
    act(() => void vi.advanceTimersByTime(5000))
    expect(result.current.index).toBe(1)
  })

  it('holds during interaction and resumes after the inactivity period', () => {
    const { result } = renderHook(() => useCarouselEngine(opts))
    act(() => void vi.advanceTimersByTime(4000))
    act(() => result.current.interact())
    act(() => void vi.advanceTimersByTime(19_000))
    expect(result.current.index).toBe(0)
    act(() => void vi.advanceTimersByTime(1000)) // hold released, dwell restarts
    act(() => void vi.advanceTimersByTime(5000))
    expect(result.current.index).toBe(1)
  })

  it('stops while the tab is hidden', () => {
    const { result } = renderHook(() => useCarouselEngine(opts))
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    act(() => void vi.advanceTimersByTime(30_000))
    expect(result.current.index).toBe(0)
    vis.mockReturnValue('visible')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    act(() => void vi.advanceTimersByTime(5000))
    expect(result.current.index).toBe(1)
    vis.mockRestore()
  })

  it('keeps the active slide when the list is reordered', () => {
    const { result, rerender } = renderHook((p) => useCarouselEngine(p), { initialProps: { ...opts, autoRotate: false } })
    act(() => result.current.goTo(1)) // 'b'
    rerender({ ...opts, autoRotate: false, ids: ['c', 'a', 'b'] })
    expect(result.current.index).toBe(2)
  })
})

describe('<Carousel>', () => {
  const Broken = () => {
    throw new Error('kaboom')
  }
  const reg = buildRegistry([
    fake('broken', { title: 'BROKEN', load: async () => ({ default: Broken }) }),
    fake('fine', { priority: 1 }),
  ])
  const ui = (d: Partial<DisplayConfig> = {}) => (
    <MemoryRouter>
      <StaticSettings settings={{ ...DEFAULT_SETTINGS, display: display({ auto_rotate: false, ...d }) }}>
        <Carousel registry={reg} />
      </StaticSettings>
    </MemoryRouter>
  )

  it('contains a crashing slide and keeps navigating', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(ui())
    expect(await screen.findByText("This view couldn't load.")).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Next slide'))
    expect(await screen.findByText('slide fine')).toBeInTheDocument()
    err.mockRestore()
  })

  it('navigates with swipe gestures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(ui())
    const area = screen.getByRole('group', { name: 'BROKEN' }).parentElement!
    fireEvent.pointerDown(area, { clientX: 300, clientY: 100 })
    fireEvent.pointerUp(area, { clientX: 100, clientY: 110 })
    expect(await screen.findByText('slide fine')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'FINE' })).toHaveAttribute('aria-selected', 'true')
  })
})
