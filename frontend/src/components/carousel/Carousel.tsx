import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useSettings } from '@/app/providers/SettingsProvider'
import { useNow } from '@/hooks/useNow'
import type { SlideDefinition } from '@/types/slide'
import { registry as defaultRegistry, slideComponent } from './registry'
import { resolveSlides } from './resolveSlides'
import { SlideBoundary } from './SlideBoundary'
import { useCarouselEngine } from './useCarouselEngine'
import { CarouselControls } from './CarouselControls'

interface Props {
  registry?: Map<string, SlideDefinition>
  /** Desk mode hides controls until the screen is touched. */
  chromeless?: boolean
}

/**
 * Renders whichever slides the user's display config resolves to. It knows nothing about
 * individual slides beyond their registry definition.
 */
export function Carousel({ registry = defaultRegistry, chromeless = false }: Props) {
  const { settings } = useSettings()
  const display = settings.display
  const minute = useNow(60_000)
  const { slides, density, profile } = useMemo(
    () => resolveSlides(registry, display, minute),
    // re-resolve on the minute for time-of-day rules
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [registry, display, minute.getHours(), minute.getMinutes()],
  )
  const ids = useMemo(() => slides.map((s) => s.def.id), [slides])
  const durations = useMemo(() => slides.map((s) => s.duration), [slides])
  const engine = useCarouselEngine({
    ids,
    durations,
    autoRotate: display.auto_rotate,
    resumeAfterSeconds: display.resume_after_seconds,
    storageKey: 'deskos.carousel.active',
  })

  // Mount slides lazily on first visit, then keep them mounted so their state survives.
  const [visited, setVisited] = useState<Set<string>>(() => new Set())
  const activeId = ids[engine.index]
  useEffect(() => {
    if (activeId && !visited.has(activeId)) setVisited((v) => new Set(v).add(activeId))
  }, [activeId, visited])

  // Swipe
  const start = useRef<{ x: number; y: number } | null>(null)
  const onPointerDown = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY }
    engine.interact()
  }
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.5) {
      if (dx < 0) engine.next()
      else engine.prev()
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return
      if (e.key === 'ArrowRight') engine.next()
      else if (e.key === 'ArrowLeft') engine.prev()
      else if (e.key === ' ') engine.togglePause()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine])

  return (
    <section
      className="relative flex h-full w-full flex-col select-none"
      aria-roledescription="carousel"
      aria-label={`DESKOS — ${profile} profile`}
      data-transition={display.transition}
    >
      <div
        className="relative flex-1 touch-pan-y overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (start.current = null)}
      >
        {slides.map(({ def }, i) => {
          const active = i === engine.index
          if (!active && !visited.has(def.id)) return null
          const C = slideComponent(def)
          return (
            <div
              key={def.id}
              className="slide-layer"
              data-active={active}
              aria-hidden={!active}
              inert={!active}
              role="group"
              aria-roledescription="slide"
              aria-label={def.title}
            >
              <SlideBoundary title={def.title}>
                <C active={active} density={density} onInteract={engine.interact} />
              </SlideBoundary>
            </div>
          )
        })}
      </div>
      <CarouselControls engine={engine} titles={slides.map((s) => s.def.title)} chromeless={chromeless} />
    </section>
  )
}
