import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { DEFAULT_SETTINGS } from '@/config/defaults'
import { useResource } from '@/hooks/useResource'
import { get, patch } from '@/services/api/client'
import type { SettingsDoc } from '@/types/settings'

interface SettingsState {
  settings: SettingsDoc
  loaded: boolean
  update: (p: Partial<SettingsDoc>) => Promise<void>
}

const Ctx = createContext<SettingsState | null>(null)

function applyTheme(s: SettingsDoc) {
  const root = document.documentElement
  const { theme, custom_colors: c } = s.display
  root.dataset.theme = theme === 'custom' ? 'midnight' : theme
  const vars = { '--bg': c.bg, '--surface': c.bg, '--fg': c.fg, '--accent': c.accent }
  for (const [k, v] of Object.entries(vars)) {
    if (theme === 'custom') root.style.setProperty(k, v)
    else root.style.removeProperty(k)
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || '#121214')
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const res = useResource('settings', () => get<SettingsDoc>('/api/settings'))
  const settings = res.data ?? DEFAULT_SETTINGS
  const { refresh } = res

  useEffect(() => applyTheme(settings), [settings])

  const update = useCallback(
    async (p: Partial<SettingsDoc>) => {
      await patch<SettingsDoc>('/api/settings', p)
      await refresh()
    },
    [refresh],
  )

  const value = useMemo(() => ({ settings, loaded: res.data !== undefined, update }), [settings, res.data, update])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSettings() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSettings outside SettingsProvider')
  return v
}

/** Test/storybook helper: fixed settings without network. */
export function StaticSettings({ settings, children }: { settings: SettingsDoc; children: ReactNode }) {
  return <Ctx.Provider value={{ settings, loaded: true, update: async () => {} }}>{children}</Ctx.Provider>
}
