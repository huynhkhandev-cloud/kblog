import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Field } from '../components/Field'
import { safe_next } from '../components/RequireAuth'
import { ErrorNotice } from '../components/State'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel lg lg-strong" style={{ maxWidth: 560, margin: '0 auto' }}>
      <h1 style={{ fontSize: '2rem' }}>{title}</h1>
      {children}
    </section>
  )
}

/** Runs a submit once at a time and keeps the typed values on failure. */
function useSubmit<T>(action: () => Promise<T>, done: (value: T) => void) {
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState<ApiError>()
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    set_busy(true)
    set_error(undefined)
    try {
      done(await action())
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', 'Something went wrong.'))
    } finally {
      set_busy(false)
    }
  }
  return { busy, error, submit }
}

export function LoginPage() {
  const { profile, sign_in } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safe_next(params.get('next'))
  const [email, set_email] = useState('')
  const [password, set_password] = useState('')
  const { busy, error, submit } = useSubmit(() => sign_in(email, password), () => navigate(next, { replace: true }))

  if (profile) return <Navigate to={next} replace />
  const message = error?.status === 401 ? 'Email or password is incorrect.' : error?.status === 429 ? `Too many attempts. ${error.message}` : undefined
  return (
    <Card title="Sign in">
      <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
        <Field label="Email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => set_email(event.target.value)} required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => set_password(event.target.value)} required />
        {error && <p className="notice error" role="alert">{message ?? error.message}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="row hint"><Link to="/forgot">Forgot your password?</Link><Link to="/register">Create an account</Link></p>
      </form>
    </Card>
  )
}

export function RegisterPage() {
  const [form, set_form] = useState({ email: '', handle: '', display_name: '', password: '' })
  const [sent, set_sent] = useState(false)
  const { busy, error, submit } = useSubmit(() => api.post('/public/auth/register', form), () => set_sent(true))
  const change = (key: keyof typeof form) => (event: { target: { value: string } }) => set_form((current) => ({ ...current, [key]: event.target.value }))

  if (sent) {
    return (
      <Card title="Check your inbox">
        <p>We sent a verification link to <strong>{form.email}</strong>. Open it to activate your account.</p>
        <button type="button" className="btn btn-ghost" onClick={() => void api.post('/public/auth/resend', { email: form.email })}>Send it again</button>
      </Card>
    )
  }
  return (
    <Card title="Create your account">
      <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={change('email')} error={error} required />
        <Field label="Public handle" name="handle" autoComplete="username" hint="3–30 characters: lowercase letters, digits and underscores. Shown on your articles." value={form.handle} onChange={change('handle')} error={error} required />
        <Field label="Display name" name="display_name" autoComplete="name" value={form.display_name} onChange={change('display_name')} error={error} required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 12 characters." value={form.password} onChange={change('password')} error={error} required />
        {error && error.fields.length === 0 && <ErrorNotice error={error} />}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p className="hint">Already have one? <Link to="/login">Sign in</Link></p>
      </form>
    </Card>
  )
}

/** The token travels in the URL fragment, so it never reaches server logs; it is read once and removed. */
function fragment_token(): string {
  return new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''
}

export function VerifyPage() {
  const [state, set_state] = useState<'working' | 'ok' | 'failed'>('working')
  useEffect(() => {
    const token = fragment_token()
    history.replaceState(null, '', window.location.pathname)
    if (!token) { set_state('failed'); return }
    api.post('/public/auth/verify', { token }).then(() => set_state('ok'), () => set_state('failed'))
  }, [])
  return (
    <Card title="Verify your email">
      {state === 'working' && <p role="status">Checking your link…</p>}
      {state === 'ok' && <><p role="status">Your email is verified.</p><Link className="btn btn-primary" to="/login">Sign in</Link></>}
      {state === 'failed' && <><p role="alert">This link is invalid or has expired.</p><Link className="btn btn-ghost" to="/register">Request a new one</Link></>}
    </Card>
  )
}

export function ForgotPage() {
  const [email, set_email] = useState('')
  const [sent, set_sent] = useState(false)
  const { busy, error, submit } = useSubmit(() => api.post('/public/auth/forgot', { email }), () => set_sent(true))
  return (
    <Card title="Reset your password">
      {sent ? <p role="status">If that email has an account, a reset link is on its way.</p> : (
        <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
          <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => set_email(event.target.value)} error={error} required />
          {error && error.fields.length === 0 && <ErrorNotice error={error} />}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
    </Card>
  )
}

export function ResetPage() {
  const [token] = useState(fragment_token)
  const [password, set_password] = useState('')
  const [done, set_done] = useState(false)
  useEffect(() => { history.replaceState(null, '', window.location.pathname) }, [])
  const { busy, error, submit } = useSubmit(() => api.post('/public/auth/reset', { token, password }), () => { set_password(''); set_done(true) })
  if (!token) return <Card title="Reset your password"><p role="alert">This link is invalid or has expired.</p><Link className="btn btn-ghost" to="/forgot">Request a new link</Link></Card>
  return (
    <Card title="Choose a new password">
      {done ? <><p role="status">Password updated.</p><Link className="btn btn-primary" to="/login">Sign in</Link></> : (
        <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 12 characters." value={password} onChange={(event) => set_password(event.target.value)} error={error} required />
          {error && error.fields.length === 0 && <ErrorNotice error={error} />}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
        </form>
      )}
    </Card>
  )
}
