import { useState } from 'react'
import { useAuth } from '@/app/providers/AuthProvider'
import { useResource } from '@/hooks/useResource'
import { del, get, post } from '@/services/api/client'
import { relative } from '@/utils/format'

interface Session {
  id: number
  label: string
  created_at: string
  current: boolean
}

export function AccountSection() {
  const { user, logout } = useAuth()
  const sessions = useResource('sessions', () => get<Session[]>('/api/auth/sessions'))
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState('')
  const [delPw, setDelPw] = useState('')

  const change = async () => {
    try {
      await post('/api/auth/change-password', { current_password: cur, new_password: next })
      setCur('')
      setNext('')
      setMsg('Password changed. Other devices were signed out.')
      await sessions.refresh()
    } catch (e) {
      setMsg((e as Error).message)
    }
  }

  return (
    <div className="grid max-w-xl gap-10">
      <p className="text-muted">Signed in as {user?.email}</p>
      <div>
        <h3 className="label mb-2">Signed-in devices</h3>
        {sessions.data?.map((s) => (
          <div key={s.id} className="flex items-center gap-3 border-b rule py-2 text-sm">
            <span className="flex-1 truncate" title={s.label}>{s.label || 'Unknown device'}</span>
            <span className="label">{s.current ? 'this device' : relative(s.created_at)}</span>
            {!s.current && <button className="label hover:text-danger" onClick={() => del(`/api/auth/sessions/${s.id}`).then(sessions.refresh)}>sign out</button>}
          </div>
        ))}
      </div>
      <form className="grid gap-3" onSubmit={(e) => (e.preventDefault(), void change())}>
        <h3 className="label">Change password</h3>
        <input className="field" type="password" placeholder="Current password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
        <input className="field" type="password" placeholder="New password (10+ characters)" autoComplete="new-password" minLength={10} value={next} onChange={(e) => setNext(e.target.value)} required />
        <button className="btn self-start">Change password</button>
        {msg && <p className="text-sm text-muted">{msg}</p>}
      </form>
      <button className="btn self-start" onClick={logout}>Sign out</button>
      <div className="border border-danger/40 p-4">
        <h3 className="label text-danger">Delete account</h3>
        <p className="mt-2 text-sm text-muted">Permanently deletes your account and all data on this server: tasks, notes, health logs, devices, reminders, integrations and career data.</p>
        <div className="mt-3 flex gap-2">
          <input className="field" type="password" placeholder="Password to confirm" value={delPw} onChange={(e) => setDelPw(e.target.value)} />
          <button
            className="btn shrink-0 border-danger text-danger"
            disabled={!delPw}
            onClick={async () => {
              if (!confirm('Delete your DESKOS account and all its data? This cannot be undone.')) return
              try {
                await post('/api/auth/delete-account', { password: delPw })
                await logout()
              } catch (e) {
                setMsg((e as Error).message)
              }
            }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
