import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { Field } from '../components/Field'
import { useSession } from '../hooks/useSession'
import { ApiError } from '../lib/api.client'

const safe_next = (value: string | null) => (value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/dashboard')

export function LoginPage() {
  const { profile, sign_in } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safe_next(params.get('next'))
  const [email, set_email] = useState('')
  const [password, set_password] = useState('')
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState<string>()

  if (profile) return <Navigate to={next} replace />
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    set_busy(true); set_error(undefined)
    try { await sign_in(email, password); navigate(next, { replace: true }) } catch (failure) {
      set_error(failure instanceof ApiError && failure.status === 401 ? 'Email or password is incorrect.' : failure instanceof ApiError ? failure.message : 'Something went wrong.')
    } finally { set_busy(false) }
  }
  return (
    <div className="signin lg lg-strong">
      <div className="signin-art">
        <span>kbog <b>console</b></span>
        <h2>Keep the stories good.</h2>
        <ul><li>Review reports and comments</li><li>Look after posts, people and topics</li><li>See how the week is going</li></ul>
      </div>
      <section>
        <h1>Sign in</h1>
        <p className="muted">For editors and admins.</p>
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <Field label="Email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => set_email(event.target.value)} required />
          <Field label="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => set_password(event.target.value)} required />
          {error && <p className="notice error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </section>
    </div>
  )
}
