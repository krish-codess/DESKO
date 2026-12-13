import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApplications, saveApplication, removeApplication, STATUS_TONE } from '@/features/career/api'
import type { CareerStatus } from '@/features/career/types'
import { useResource } from '@/hooks/useResource'
import { del, get, post, put } from '@/services/api/client'

interface Status {
  provider: 'google_calendar' | 'career_tracker'
  available: boolean
  status: 'not_connected' | 'connected' | 'revoked' | 'error'
  meta: { calendars?: string[] | null; created_at?: string }
}

export function IntegrationsSection() {
  const list = useResource('integrations', () => get<Status[]>('/api/integrations'), { topics: ['integrations', 'agenda'] })
  const [params] = useSearchParams()
  const result = params.get('integration') === 'google' ? params.get('result') : null
  const google = list.data?.find((s) => s.provider === 'google_calendar')
  const career = list.data?.find((s) => s.provider === 'career_tracker')
  return (
    <div className="grid gap-12">
      {result && <p className={`text-sm ${result === 'connected' ? 'text-green' : 'text-warn'}`}>Google Calendar: {result}.</p>}
      {google && <GoogleCard s={google} onChange={list.refresh} />}
      {career && <CareerCard s={career} onChange={list.refresh} />}
    </div>
  )
}

function GoogleCard({ s, onChange }: { s: Status; onChange: () => Promise<void> }) {
  const [cals, setCals] = useState<{ id: string; name: string; selected: boolean }[] | null>(null)
  const [err, setErr] = useState('')
  const connect = async () => {
    try {
      window.location.href = (await get<{ url: string }>('/api/integrations/google/connect')).url
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const loadCals = async () => {
    try {
      setCals(await get('/api/integrations/google/calendars'))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div>
      <h3 className="text-xl font-light">Google Calendar</h3>
      <p className="mt-1 text-sm text-muted">
        Read your agenda, check availability, and create events — only when you approve them. Tokens are encrypted on the server.
      </p>
      {!s.available ? (
        <p className="mt-3 text-sm text-warn">Not configured on this server. The operator must set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (docs/setup.md).</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={`label ${s.status === 'connected' ? 'text-green' : s.status === 'revoked' ? 'text-warn' : ''}`}>{s.status.replace('_', ' ')}</span>
          {s.status !== 'connected' && <button className="btn btn-primary" onClick={connect}>{s.status === 'revoked' ? 'Reconnect' : 'Connect'}</button>}
          {s.status === 'connected' && <button className="btn" onClick={loadCals}>Choose calendars</button>}
          {s.status !== 'not_connected' && (
            <button className="btn btn-ghost" onClick={() => confirm('Disconnect Google Calendar and revoke access?') && del('/api/integrations/google').then(onChange)}>
              Disconnect
            </button>
          )}
        </div>
      )}
      {cals && (
        <div className="mt-4">
          {cals.map((c) => (
            <label key={c.id} className="flex items-center gap-3 border-b rule py-2">
              <input type="checkbox" checked={c.selected} onChange={(e) => setCals(cals.map((x) => (x.id === c.id ? { ...x, selected: e.target.checked } : x)))} />
              {c.name}
            </label>
          ))}
          <button className="btn mt-3" onClick={() => put('/api/integrations/google/calendars', { calendars: cals.filter((c) => c.selected).map((c) => c.id) }).then(() => setCals(null))}>
            Save selection
          </button>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  )
}

const STATUSES: CareerStatus[] = ['saved', 'applied', 'screening', 'shortlisted', 'interview', 'offer', 'rejected', 'withdrawn', 'ghosted']

function CareerCard({ s, onChange }: { s: Status; onChange: () => Promise<void> }) {
  const [token, setToken] = useState<{ token: string; webhook_url: string } | null>(null)
  const apps = useApplications()
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const issue = async () => {
    if (s.status === 'connected' && !confirm('Issue a new token? The current one stops working.')) return
    setToken(await post('/api/integrations/career/token'))
    await onChange()
  }
  return (
    <div>
      <h3 className="text-xl font-light">Career tracker</h3>
      <p className="mt-1 text-sm text-muted">
        Your external job-search system pushes application updates to DESKOS's webhook. DESKOS never submits applications or contacts anyone. See docs/api.md for the payload.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className={`label ${s.status === 'connected' ? 'text-green' : ''}`}>{s.status.replace('_', ' ')}</span>
        <button className="btn" onClick={issue}>{s.status === 'connected' ? 'Rotate token' : 'Create webhook token'}</button>
        {s.status === 'connected' && <button className="btn btn-ghost" onClick={() => del('/api/integrations/career').then(onChange)}>Revoke</button>}
      </div>
      {token && (
        <div className="mt-4 border border-accent p-4 font-mono text-xs">
          <p className="label mb-2 text-accent">Shown once</p>
          <p>POST {token.webhook_url}</p>
          <p className="break-all">Authorization: Bearer {token.token}</p>
        </div>
      )}
      <h4 className="label mb-2 mt-8">Applications (manual edits)</h4>
      <ul>
        {apps.data?.map((a) => (
          <li key={a.id} className="grid grid-cols-[1fr_8rem_auto] items-center gap-3 border-b rule py-1.5 text-sm">
            <span className="truncate">
              {a.company} <span className="text-muted">· {a.role}</span>
              {a.source === 'webhook' && <span className="label ml-2">synced</span>}
            </span>
            <select className={`field bg-bg py-1 text-xs ${STATUS_TONE[a.status] ?? ''}`} value={a.status} onChange={(e) => saveApplication({ id: a.id, company: a.company, role: a.role, status: e.target.value as CareerStatus }).then(apps.refresh)} aria-label={`Status for ${a.company}`}>
              {STATUSES.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
            <button className="text-muted hover:text-danger" onClick={() => removeApplication(a.id).then(apps.refresh)} aria-label={`Delete ${a.company}`}>✕</button>
          </li>
        ))}
      </ul>
      <form className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2" onSubmit={(e) => (e.preventDefault(), void saveApplication({ company, role }).then(() => (setCompany(''), setRole(''), apps.refresh())))}>
        <input className="field" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} required aria-label="Company" />
        <input className="field" placeholder="Role" value={role} onChange={(e) => setRole(e.target.value)} required aria-label="Role" />
        <button className="btn">Add</button>
      </form>
    </div>
  )
}
