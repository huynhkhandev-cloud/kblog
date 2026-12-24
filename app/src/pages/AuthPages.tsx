import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { AuthField } from '../components/auth/AuthField'
import { useAuthOutlet } from '../components/auth/AuthLayout'
import { ProviderButtons } from '../components/auth/ProviderButtons'
import { Icon, type IconName } from '../components/Icon'
import { safe_next } from '../components/RequireAuth'
import { ErrorNotice } from '../components/State'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import { useI18n } from '../lib/i18n'

function Submit({ busy, label, busy_label }: { busy: boolean; label: string; busy_label: string }) {
  return (
    <button type="submit" className="btn submit-pill" disabled={busy}>
      <span>{busy ? busy_label : label}</span><Icon name="arrow" />
    </button>
  )
}

function Mark({ icon, busy }: { icon: IconName; busy?: boolean }) {
  return <span className="auth-mark" data-busy={busy ? '' : undefined} aria-hidden="true"><Icon name={icon} size={26} /></span>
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
  const { t } = useI18n()
  const { profile, sign_in } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safe_next(params.get('next'))
  const [email, set_email] = useState('')
  const [password, set_password] = useState('')
  const { busy, error, submit } = useSubmit(() => sign_in(email, password), () => navigate(next, { replace: true }))

  if (profile) return <Navigate to={next} replace />
  const message = error?.status === 401 ? t('auth.bad_credentials') : error?.status === 429 ? t('auth.too_many') : error?.message
  return (
    <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
      <AuthField label={t('auth.email')} name="email" icon="mail" type="email" autoComplete="username" value={email} onChange={(event) => set_email(event.target.value)} required />
      <AuthField label={t('auth.password')} name="password" icon="lock" type="password" autoComplete="current-password" value={password} onChange={(event) => set_password(event.target.value)} required />
      {error && <p className="notice error" role="alert">{message}</p>}
      <Submit busy={busy} label={t('auth.tab_login')} busy_label={t('auth.signing_in')} />
      <Link className="auth-link" to="/forgot">{t('auth.forgot_link')}</Link>
      <ProviderButtons next={next} />
    </form>
  )
}

export function RegisterPage() {
  const { t } = useI18n()
  const { set_draft } = useAuthOutlet()
  const [form, set_form] = useState({ email: '', handle: '', display_name: '', password: '' })
  const [sent, set_sent] = useState(false)
  const [resent, set_resent] = useState(false)
  const { busy, error, submit } = useSubmit(() => api.post('/public/auth/register', form), () => set_sent(true))
  const change = (key: keyof typeof form) => (event: { target: { value: string } }) => set_form((current) => ({ ...current, [key]: event.target.value }))

  // The card on the desk follows what is typed.
  useEffect(() => { set_draft({ name: form.display_name, handle: form.handle }) }, [form.display_name, form.handle, set_draft])

  if (sent) {
    return (
      <>
        <Mark icon="mail" />
        <h2>{t('auth.inbox_title')}</h2>
        <p role="status">{t('auth.sent_to', { email: form.email })}</p>
        <button type="button" className="btn btn-ghost" onClick={() => void api.post('/public/auth/resend', { email: form.email }).then(() => set_resent(true))}><Icon name="refresh" size={16} />{resent ? t('auth.resent') : t('auth.resend')}</button>
      </>
    )
  }
  return (
    <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
      <AuthField label={t('auth.email')} name="email" icon="mail" type="email" autoComplete="email" value={form.email} onChange={change('email')} error={error} required />
      <AuthField label={t('auth.display_name')} name="display_name" icon="user" autoComplete="name" value={form.display_name} onChange={change('display_name')} error={error} required />
      <AuthField label={t('auth.handle')} name="handle" icon="at" autoComplete="username" hint={t('auth.handle_hint')} value={form.handle} onChange={change('handle')} error={error} required />
      <AuthField label={t('auth.password')} name="password" icon="lock" type="password" autoComplete="new-password" hint={t('auth.password_hint')} meter value={form.password} onChange={change('password')} error={error} required />
      {error && error.fields.length === 0 && <ErrorNotice error={error} />}
      <Submit busy={busy} label={t('auth.tab_register')} busy_label={t('auth.creating')} />
      <ProviderButtons next="/" />
    </form>
  )
}

/** The token travels in the URL fragment, so it never reaches server logs; it is read once and removed. */
function fragment_token(): string {
  return new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''
}

export function VerifyPage() {
  const { t } = useI18n()
  const [state, set_state] = useState<'working' | 'ok' | 'failed'>('working')
  useEffect(() => {
    const token = fragment_token()
    history.replaceState(null, '', window.location.pathname)
    if (!token) { set_state('failed'); return }
    api.post('/public/auth/verify', { token }).then(() => set_state('ok'), () => set_state('failed'))
  }, [])
  return (
    <>
      {state === 'working' && <><Mark icon="refresh" busy /><p role="status">{t('auth.checking')}</p></>}
      {state === 'ok' && <><Mark icon="check" /><p role="status">{t('auth.verified')}</p><Link className="btn submit-pill" to="/login"><span>{t('auth.tab_login')}</span><Icon name="arrow" /></Link></>}
      {state === 'failed' && <><Mark icon="cross" /><p role="alert">{t('auth.link_invalid')}</p><Link className="btn btn-ghost" to="/register">{t('auth.request_new')}</Link></>}
    </>
  )
}

export function ForgotPage() {
  const { t } = useI18n()
  const [email, set_email] = useState('')
  const [sent, set_sent] = useState(false)
  const { busy, error, submit } = useSubmit(() => api.post('/public/auth/forgot', { email }), () => set_sent(true))
  return (
    <>
      {sent ? <><Mark icon="check" /><p role="status">{t('auth.reset_sent')}</p></> : (
        <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
          <AuthField label={t('auth.email')} name="email" icon="mail" type="email" autoComplete="email" value={email} onChange={(event) => set_email(event.target.value)} error={error} required />
          {error && error.fields.length === 0 && <ErrorNotice error={error} />}
          <Submit busy={busy} label={t('auth.send_reset')} busy_label={t('auth.sending')} />
        </form>
      )}
      <Link className="auth-link" to="/login">{t('auth.back_to_login')}</Link>
    </>
  )
}

export function ResetPage() {
  const { t } = useI18n()
  const [token] = useState(fragment_token)
  const [password, set_password] = useState('')
  const [done, set_done] = useState(false)
  useEffect(() => { history.replaceState(null, '', window.location.pathname) }, [])
  const { busy, error, submit } = useSubmit(() => api.post('/public/auth/reset', { token, password }), () => { set_password(''); set_done(true) })
  if (!token) return <><Mark icon="cross" /><p role="alert">{t('auth.link_invalid')}</p><Link className="btn btn-ghost" to="/forgot">{t('auth.request_link')}</Link></>
  if (done) return <><Mark icon="check" /><p role="status">{t('auth.password_updated')}</p><Link className="btn submit-pill" to="/login"><span>{t('auth.tab_login')}</span><Icon name="arrow" /></Link></>
  return (
    <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
      <AuthField label={t('auth.new_password')} name="password" icon="lock" type="password" autoComplete="new-password" hint={t('auth.password_hint')} meter value={password} onChange={(event) => set_password(event.target.value)} error={error} required />
      {error && error.fields.length === 0 && <ErrorNotice error={error} />}
      <Submit busy={busy} label={t('auth.update_password')} busy_label={t('auth.saving')} />
    </form>
  )
}
