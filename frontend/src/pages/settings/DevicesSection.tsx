import { useState } from 'react'
import { useDevices } from '@/features/laptop-health/api'
import { del, patch, post, serverUrl } from '@/services/api/client'
import { relative } from '@/utils/format'

export function DevicesSection() {
  const devices = useDevices()
  const [name, setName] = useState('')
  const [issued, setIssued] = useState<{ name: string; token: string } | null>(null)
  const [err, setErr] = useState('')
  const server = serverUrl() || window.location.origin

  const pair = async () => {
    setErr('')
    try {
      const r = await post<{ token: string; device: { name: string } }>('/api/devices', { name })
      setIssued({ name: r.device.name, token: r.token })
      setName('')
      await devices.refresh()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <div className="grid gap-6">
      <p className="max-w-xl text-sm text-muted">
        The Windows agent sends read-only system metrics to this server over an outbound connection. It accepts no commands except pause/resume of its own reporting. No router or firewall changes are needed.
      </p>
      <ul>
        {devices.data?.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 border-b rule py-2">
            <span className={`h-1.5 w-1.5 rounded-full ${d.online ? 'bg-green' : 'bg-line'}`} />
            <span className="flex-1">{d.name}</span>
            <span className="label">{d.paused ? 'paused' : d.online ? 'online' : d.last_seen_at ? `seen ${relative(d.last_seen_at)}` : 'never connected'}</span>
            <button className="label hover:text-fg" onClick={() => patch(`/api/devices/${d.id}`, { paused: !d.paused }).then(devices.refresh)}>
              {d.paused ? 'resume' : 'pause'}
            </button>
            <button
              className="label hover:text-danger"
              onClick={() => confirm(`Disconnect ${d.name}? Its token stops working immediately.`) && del(`/api/devices/${d.id}`).then(devices.refresh)}
            >
              disconnect
            </button>
          </li>
        ))}
      </ul>
      <form className="flex items-end gap-2" onSubmit={(e) => (e.preventDefault(), void pair())}>
        <label className="flex-1">
          <span className="label">New laptop name</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Home laptop" required maxLength={80} />
        </label>
        <button className="btn">Pair</button>
      </form>
      {err && <p className="text-sm text-danger">{err}</p>}
      {issued && (
        <div className="border border-accent p-4">
          <p className="label text-accent">Agent token for {issued.name} — shown once</p>
          <p className="mt-2 text-sm">On the laptop, in PowerShell inside the DESKOS laptop-agent folder (see docs/laptop-agent.md):</p>
          <pre className="mt-2 overflow-x-auto bg-surface p-3 font-mono text-xs">{`powershell -ExecutionPolicy Bypass -File installer\\install.ps1 -Server ${server} -Token ${issued.token}`}</pre>
          <button className="btn mt-3 h-9 min-h-0" onClick={() => navigator.clipboard?.writeText(issued.token)}>
            Copy token
          </button>
          <button className="btn btn-ghost mt-3 h-9 min-h-0" onClick={() => setIssued(null)}>
            Done
          </button>
        </div>
      )}
    </div>
  )
}
