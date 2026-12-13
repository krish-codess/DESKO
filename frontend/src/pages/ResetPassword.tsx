import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { post } from '@/services/api/client'
import { AuthLayout, Field } from './AuthLayout'

export default function ResetPassword() {
  const token = useSearchParams()[0].get('token')
  const [value, setValue] = useState('')
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setMsg('')
    try {
      if (token) {
        await post('/api/auth/password-reset/confirm', { token, password: value })
        setDone(true)
        setMsg('Password updated. All devices were signed out.')
      } else {
        const r = await post<{ status: string }>('/api/auth/password-reset/request', { email: value })
        setDone(true)
        setMsg(`${r.status} On a personal server without email configured, the link appears in the server log.`)
      }
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={token ? 'New password' : 'Reset password'} foot={<Link className="underline" to="/login">Back to sign in</Link>}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {!done &&
          (token ? (
            <Field label="New password · at least 10 characters" type="password" minLength={10} required value={value} onChange={(e) => setValue(e.target.value)} />
          ) : (
            <Field label="Email" type="email" required value={value} onChange={(e) => setValue(e.target.value)} />
          ))}
        {msg && <p className="mb-4 text-sm text-muted" role="status">{msg}</p>}
        {!done && (
          <button className="btn btn-primary w-full" disabled={busy}>
            {token ? 'Set password' : 'Send reset link'}
          </button>
        )}
      </form>
    </AuthLayout>
  )
}
