import type { DisplayConfig, ProfileConfig, SlideEntry } from '@/types/settings'
import type { SlideDefinition } from '@/types/slide'

export interface ResolvedSlide {
  def: SlideDefinition
  duration: number
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function inWindow(now: Date, start: string, end: string) {
  const t = now.getHours() * 60 + now.getMinutes()
  const s = minutes(start)
  const e = minutes(end)
  return s <= e ? t >= s && t < e : t >= s || t < e
}

/** The profile in force right now: first matching time rule, else the user's chosen profile. */
export function activeProfile(display: DisplayConfig, now: Date): string {
  return display.schedule.find((r) => inWindow(now, r.start, r.end))?.profile ?? display.active_profile
}

/** Default slide list for a profile, derived from the registry. */
export function defaultProfile(registry: Map<string, SlideDefinition>, profile: string): ProfileConfig {
  const slides: SlideEntry[] = [...registry.values()].map((d) => ({
    id: d.id,
    enabled: d.profiles.includes(profile as never),
    duration: d.defaultDuration,
  }))
  return { slides, density: 'calm' }
}

/**
 * Merge the stored profile config with the registry: stored order and settings win; slides the
 * user has never seen (newly added modules) are appended using their own defaults; IDs that no
 * longer exist in the registry are ignored.
 */
export function profileEntries(registry: Map<string, SlideDefinition>, display: DisplayConfig, profile: string) {
  const stored = display.profiles[profile]
  const base = defaultProfile(registry, profile)
  if (!stored) return base
  const known = stored.slides.filter((s) => registry.has(s.id))
  const seen = new Set(known.map((s) => s.id))
  return { density: stored.density, slides: [...known, ...base.slides.filter((s) => !seen.has(s.id))] }
}

export function resolveSlides(
  registry: Map<string, SlideDefinition>,
  display: DisplayConfig,
  now: Date,
): { profile: string; density: ProfileConfig['density']; slides: ResolvedSlide[] } {
  const profile = activeProfile(display, now)
  const cfg = profileEntries(registry, display, profile)
  const slides = cfg.slides
    .filter((s) => s.enabled)
    .map((s) => ({ def: registry.get(s.id)!, duration: s.duration }))
    .filter(({ def }) => !def.timeOfDay || inWindow(now, def.timeOfDay.start, def.timeOfDay.end))
  // Never show an empty screen: fall back to the first registered slide.
  if (!slides.length && registry.size) {
    const first = registry.values().next().value!
    slides.push({ def: first, duration: first.defaultDuration })
  }
  return { profile, density: cfg.density, slides }
}
