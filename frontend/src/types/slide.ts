import type { ComponentType } from 'react'
import type { Density, ProfileId } from './settings'

export interface SlideProps {
  /** True while this slide is on screen. Inactive slides stay mounted to keep their state. */
  active: boolean
  density: Density
  /** Call on any touch interaction so the carousel pauses auto-rotation. */
  onInteract: () => void
}

export interface SlideDefinition {
  /** Stable, kebab-case. Stored in user display configs. */
  id: string
  title: string
  description: string
  /** Lazy component loader; each slide is its own chunk. */
  load: () => Promise<{ default: ComponentType<SlideProps> }>
  /** Seconds on screen before auto-advance. */
  defaultDuration: number
  /** Profiles that include this slide by default. */
  profiles: ProfileId[]
  /** Lower comes first in default ordering. */
  priority: number
  /** Integrations without which the slide shows a connect hint (it still renders). */
  requiredIntegrations?: string[]
  /** Optional local-time window, HH:MM–HH:MM, during which the slide is eligible. */
  timeOfDay?: { start: string; end: string }
  /** How old (s) data may be before the slide marks itself stale. */
  freshnessSeconds?: number
}

export const defineSlide = (d: SlideDefinition) => d
