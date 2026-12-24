import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { LangSwitch } from '../components/LangSwitch'
import { Icon, type IconName } from '../components/Icon'
import { Wallpaper } from '../components/Wallpaper'
import { useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { ApiError } from '../lib/api.client'
import '../styles/login.css'
import { useI18n } from '../hooks/useI18n'

const ORBIT: readonly (readonly [IconName, string])[] = [['flag', '#ff4b0b'], ['comment', '#0f9d8a'], ['posts', '#2f7cf6'], ['users', '#e5a00d'], ['chart', '#d63a00'], ['clock', '#4a5585']]

const safe_next = (value: string | null) => (value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/dashboard')

export function LoginPage() {
  const { t } = useI18n()
  const { profile, sign_in } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safe_next(params.get('next'))
  const [email, set_email] = useState('')
  const [password, set_password] = useState('')
  const [busy, set_busy] = useState(false)
  const [error, set_error] = useState<string>()
  const [shown, set_shown] = useState(false)
  const [caps, set_caps] = useState(false)
  const { theme, toggle } = useTheme()

  if (profile) return <Navigate to={next} replace />
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    set_busy(true); set_error(undefined)
    try { await sign_in(email, password); navigate(next, { replace: true }) } catch (failure) {
      set_error(failure instanceof ApiError && failure.status === 401 ? 'Email or password is incorrect.' : failure instanceof ApiError ? failure.message : 'Something went wrong.')
    } finally { set_busy(false) }
  }
  return (
    <div className="glass-scope shell login">
      <Wallpaper />
      <header className="login-top">
        <Link className="lg lg-strong login-back" to="/"><Icon name="arrow" size={18} />{t('Home')}</Link>
        <button type="button" className="lg lg-strong login-theme" onClick={toggle} aria-label={t(theme === 'dark' ? 'Use light theme' : 'Use dark theme')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button>
        <LangSwitch />
      </header>
      <main className="login-card lg lg-strong">
        <div className="login-art">
          <span className="login-brand">kbog <b>console</b></span>
          <div className="orbit" aria-hidden="true">
            <span className="orbit-core"><Icon name="shield" size={46} /></span>
            <ul>
              {ORBIT.map(([icon, tone], index) => (
                <li key={icon} style={{ '--turn': `${index * (360 / ORBIT.length)}deg`, '--tone': tone } as React.CSSProperties}><span><Icon name={icon} size={22} /></span></li>
              ))}
            </ul>
          </div>
          <h2>{t('Keep the stories good.')}</h2>
        </div>
        <section className="login-form" aria-labelledby="login-title">
          <h1 id="login-title">{t('Welcome back')}</h1>
          <p className="muted">{t('Sign in with your editor or admin account.')}</p>
          {/* Keyed by the message so a repeated failure shakes again. */}
          <form key={error} data-failed={error ? '' : undefined} onSubmit={(event) => void submit(event)}>
            <label className="login-field">
              <Icon name="mail" />
              <span>{t('Email')}</span>
              <input name="email" type="email" autoComplete="username" value={email} onChange={(event) => set_email(event.target.value)} required />
            </label>
            <div className="login-field">
              <Icon name="lock" />
              <label htmlFor="password">{t('Password')}</label>
              <input id="password" name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" value={password} required
                onChange={(event) => set_password(event.target.value)} onKeyUp={(event) => set_caps(event.getModifierState('CapsLock'))} />
              <button type="button" onClick={() => set_shown(!shown)} aria-label={t(shown ? 'Hide password' : 'Show password')} aria-pressed={shown}><Icon name={shown ? 'eye-off' : 'eye'} /></button>
            </div>
            {caps && <p className="login-caps">{t('Caps Lock is on.')}</p>}
            {error && <p className="notice error" role="alert">{t(error)}</p>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}<Icon name="arrow" size={18} /></button>
          </form>
          <p className="login-note"><Icon name="lock" size={15} />{t('Staff only. Ask an admin if you need access.')}</p>
        </section>
      </main>
    </div>
  )
}
