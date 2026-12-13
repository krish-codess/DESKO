import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/app/providers/AuthProvider'
import { AuthLayout, Field } from './AuthLayout'

export default function Register() {
  const { register, user } = useAuth()
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to="/" replace />

  return (
    <AuthLayout title="Create account" foot={<>Already registered? <Link className="underline" to="/login">Sign in</Link></>}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setErr('')
          try {
            await register(email, password, name)
            nav('/onboarding', { replace: true })
          } catch (e) {
            setErr((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password · at least 10 characters" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p className="mb-4 text-sm text-danger" role="alert">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Creating…' : 'Create account'}
        </button>
        <p className="mt-6 text-xs text-muted">Your data lives on this DESKOS server and is visible only to your account.</p>
      </form>
    </AuthLayout>
  )
}
