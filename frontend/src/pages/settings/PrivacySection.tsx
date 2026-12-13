import { useState } from 'react'
import { Toggle } from '@/components/shared/Form'
import { del } from '@/services/api/client'
import { SaveBar } from './SaveBar'
import { useSection } from './useSection'

export function PrivacySection() {
  const { draft: p, set, save, dirty, status } = useSection('privacy')
  const [cleared, setCleared] = useState('')
  return (
    <div>
      <Toggle label="Track the foreground application on my laptops" checked={p.track_active_apps} onChange={(v) => set({ track_active_apps: v, store_window_titles: v && p.store_window_titles })} />
      <Toggle label="Store window titles (can include file and page names)" checked={p.store_window_titles} onChange={(v) => set({ store_window_titles: v && p.track_active_apps })} />
      <SaveBar dirty={dirty} status={status} onSave={() => save()} />
      <div className="mt-8 flex items-center gap-4">
        <button
          className="btn"
          onClick={async () => {
            if (!confirm('Delete all recorded application history?')) return
            await del('/api/devices/apps/history')
            setCleared('Application history deleted.')
          }}
        >
          Clear app history
        </button>
        <span className="text-sm text-muted">{cleared}</span>
      </div>
    </div>
  )
}
