import { useEffect, useState } from 'react'
import { useSettings } from '@/app/providers/SettingsProvider'
import type { SettingsDoc } from '@/types/settings'

/** Local draft of one settings section with explicit save, so half-typed values never hit the server. */
export function useSection<K extends keyof SettingsDoc>(key: K) {
  const { settings, update } = useSettings()
  const [draft, setDraft] = useState<SettingsDoc[K]>(settings[key])
  const [status, setStatus] = useState('')
  const serverJson = JSON.stringify(settings[key])
  useEffect(() => setDraft(JSON.parse(serverJson)), [serverJson])
  const dirty = JSON.stringify(draft) !== serverJson
  const set = (p: Partial<SettingsDoc[K]>) => setDraft((d) => ({ ...d, ...p }))
  const save = async (override?: SettingsDoc[K]) => {
    setStatus('Saving…')
    try {
      await update({ [key]: override ?? draft } as Partial<SettingsDoc>)
      setStatus('Saved')
      setTimeout(() => setStatus(''), 2000)
    } catch (e) {
      setStatus((e as Error).message)
    }
  }
  return { draft, set, setDraft, save, dirty, status }
}
