/**
 * Slide registry. Slides self-register by exporting a definition from `features/<name>/slide.ts`;
 * adding a slide means adding a folder — nothing here or in the dashboard changes.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { SlideDefinition, SlideProps } from '@/types/slide'

const modules = import.meta.glob<SlideDefinition>('/src/features/*/slide.ts', { eager: true, import: 'default' })

export function buildRegistry(defs: SlideDefinition[]): Map<string, SlideDefinition> {
  const map = new Map<string, SlideDefinition>()
  for (const d of [...defs].sort((a, b) => a.priority - b.priority)) {
    if (!/^[a-z0-9-]{1,40}$/.test(d.id)) throw new Error(`Invalid slide id "${d.id}"`)
    if (map.has(d.id)) throw new Error(`Duplicate slide id "${d.id}"`)
    map.set(d.id, d)
  }
  return map
}

export const registry = buildRegistry(Object.values(modules))

const components = new Map<string, LazyExoticComponent<ComponentType<SlideProps>>>()
export function slideComponent(def: SlideDefinition) {
  let c = components.get(def.id)
  if (!c) {
    c = lazy(def.load)
    components.set(def.id, c)
  }
  return c
}
