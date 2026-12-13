import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/app/providers/AuthProvider'
import { serverUrl, setServerUrl } from '@/services/api/client'
import { AuthLayout, Field } from './AuthLayout'

export default function Login() {
  const { login, user } = useAuth()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [server, setServer] = useState(serverUrl())
  const [showServer, setShowServer] = useState(!!serverUrl())
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={from} replace />

  return (
    <AuthLayout
      title="Sign in"
      foot={
        <>
          No account? <Link className="underline" to="/register">Create one</Link> · <Link className="underline" to="/reset">Forgot password</Link>
        </>
      }
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setErr('')
          setServerUrl(server)
          try {
            await login(email, password)
            nav(from, { replace: true })
          } catch (e) {
            setErr((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {showServer ? (
          <Field label="Server (leave empty for this site)" type="url" placeholder="https://deskos.example.com" value={server} onChange={(e) => setServer(e.target.value)} />
        ) : (
          <button type="button" className="label mb-5 underline-offset-4 hover:underline" onClick={() => setShowServer(true)}>
            Use a different server
          </button>
        )}
        {err && <p className="mb-4 text-sm text-danger" role="alert">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  )
}
