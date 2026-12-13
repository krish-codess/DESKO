import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthProvider } from '@/app/providers/AuthProvider'
import { StaticSettings } from '@/app/providers/SettingsProvider'
import { DEFAULT_SETTINGS } from '@/config/defaults'
import type { SettingsDoc } from '@/types/settings'
import type { SlideProps } from '@/types/slide'

export const slideProps: SlideProps = { active: true, density: 'calm', onInteract: () => {} }

type Routes = Record<string, unknown | ((init?: RequestInit) => unknown)>

/** Stub fetch by path prefix. A value of `Error` simulates a network failure; a number, an HTTP status. */
export function mockApi(routes: Routes) {
  const calls: { path: string; init?: RequestInit }[] = []
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    calls.push({ path, init })
    const key = Object.keys(routes)
      .sort((a, b) => b.length - a.length)
      .find((k) => {
        const [method, p] = k.includes(' ') ? k.split(' ') : ['GET', k]
        return path.startsWith(p) && (init?.method ?? 'GET') === method
      })
    if (!key) return new Response(JSON.stringify({ detail: `unmocked ${path}` }), { status: 404 })
    const v = routes[key]
    if (v === Error) throw new TypeError('network down')
    const body = typeof v === 'function' ? (v as (i?: RequestInit) => unknown)(init) : v
    if (typeof body === 'number') return new Response(JSON.stringify({ detail: 'err' }), { status: body })
    return new Response(body === undefined ? null : JSON.stringify(body), { status: body === undefined ? 204 : 200 })
  })
  vi.stubGlobal('fetch', fn)
  return calls
}

export function renderWith(ui: ReactElement, settings: Partial<SettingsDoc> = {}) {
  localStorage.setItem('deskos.token', 'test')
  localStorage.setItem('deskos.user', JSON.stringify({ id: 1, email: 'u@x.y', display_name: 'Sam', timezone: 'UTC', onboarded: true }))
  return render(
    <MemoryRouter>
      <AuthProvider>
        <StaticSettings settings={{ ...DEFAULT_SETTINGS, ...settings }}>{ui}</StaticSettings>
      </AuthProvider>
    </MemoryRouter>,
  )
}
