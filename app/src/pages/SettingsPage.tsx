import { useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { PROVIDERS } from '../components/auth/provider.marks'
import { ErrorNotice } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { api, ApiError } from '../lib/api.client'
import { LANGUAGES, useI18n } from '../lib/i18n'
import { smooth } from '../lib/transition'
import './settings.css'

interface LoginMethods { has_password: boolean; providers: { provider: string; email?: string }[] }
const PASSWORD_MIN = 12

/** Runs one change at a time and says how it went, beside the button that started it. */
function useAction() {
  const { t } = useI18n()
  const [busy, set_busy] = useState(false)
  const [note, set_note] = useState<{ text: string; bad?: boolean }>()
  const run = async (change: () => Promise<unknown>, done: string) => {
    set_busy(true)
    set_note(undefined)
    try {
      await change()
      set_note({ text: done })
      return true
    } catch (failure) {
      const known: Record<string, string> = { wrong_password: t('settings.wrong_password'), RATE_LIMITED: t('settings.too_many') }
      set_note({ text: failure instanceof ApiError ? (known[failure.code] ?? failure.message) : t('dock.failed'), bad: true })
      return false
    } finally {
      set_busy(false)
    }
  }
  const status = <span className={note?.bad ? 'set-note bad' : 'set-note'} role="status">{note?.text}</span>
  return { busy, run, status }
}

function Card({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="set-card lg lg-strong">
      <h2><Icon name={icon} size={20} />{title}</h2>
      {children}
    </section>
  )
}

/** The light follows the pointer across the pass. Written to CSS directly: a render per mouse move would be waste. */
const shine = (event: PointerEvent<HTMLElement>) => {
  const box = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--x', `${((event.clientX - box.left) / box.width) * 100}%`)
  event.currentTarget.style.setProperty('--y', `${((event.clientY - box.top) / box.height) * 100}%`)
}

/** 0 to 4: long enough, then longer, mixed case, and a digit or symbol. A hint, not a rule. */
const strength = (value: string) => value
  ? [value.length >= PASSWORD_MIN, value.length >= PASSWORD_MIN + 4, /[a-z]/.test(value) && /[A-Z]/.test(value), /[^A-Za-z]/.test(value)].filter(Boolean).length
  : 0

export function SettingsPage() {
  const { profile, refresh } = useSession()
  const { t, language, set_language } = useI18n()
  const { theme, set_theme } = useTheme()
  const navigate = useNavigate()
  const [name, set_name] = useState(profile?.display_name ?? '')
  const [current, set_current] = useState('')
  const [next, set_next] = useState('')
  const [accepted, set_accepted] = useState(false)
  const [reveal, set_reveal] = useState(false)
  const methods = useAsync((signal) => api.get<LoginMethods>('/me/identities', undefined, signal), [])
  const rename = useAction()
  const password = useAction()
  const devices = useAction()
  const linked = useAction()
  const author = useAction()
  if (!profile) return null

  const save_name = (event: FormEvent) => {
    event.preventDefault()
    void rename.run(async () => { await api.patch('/me/profile', { display_name: name.trim() }); await refresh() }, t('settings.saved'))
  }
  const save_password = async (event: FormEvent) => {
    event.preventDefault()
    const changed = await password.run(() => api.post('/me/password', { current_password: current, new_password: next }), t('settings.password_done'))
    if (changed) { set_current(''); set_next('') }
  }
  const unlink = (provider: string) => linked.run(async () => { await api.delete(`/me/identities/${provider}`); methods.reload() }, t('settings.saved'))
  const enroll = () => author.run(async () => { await api.post('/me/author', { terms_version: 'v1' }); await refresh(); navigate('/studio') }, t('settings.saved'))

  const shown = name.trim() || profile.display_name
  const linked_to = new Map(methods.data?.providers.map((item) => [item.provider, item]))
  const checks = [
    { done: true, label: t('settings.check_email') },
    { done: methods.data?.has_password === true, label: t('settings.check_password') },
    { done: linked_to.size > 0, label: t('settings.check_linked') },
  ]
  const score = checks.filter((check) => check.done).length
  const level = strength(next)

  return (
    <div className="settings">
      <aside className="pass-side">
        <div className="pass" onPointerMove={shine}>
          <div className="pass-top">
            <span className="pass-brand">kbo<b>g</b></span>
            <span className="pass-role">{t(`settings.role_${profile.role}`)}</span>
          </div>
          <span className="pass-face" aria-hidden="true"><i>{shown.charAt(0).toUpperCase()}</i></span>
          <strong className="pass-name">{shown}</strong>
          <span className="pass-handle">@{profile.handle}</span>
          <span className="pass-mail">{profile.email}</span>
          <Link className="pass-open" to={`/people/${profile.handle}`}>{t('menu.my_page')}<Icon name="arrow" size={16} /></Link>
        </div>

        <section className="shield lg lg-strong" aria-labelledby="shield-title">
          <div className="shield-ring" style={{ '--done': score / checks.length } as React.CSSProperties} aria-hidden="true"><b>{score}/{checks.length}</b></div>
          <div>
            <h2 id="shield-title">{t('settings.shield')}</h2>
            <ul>{checks.map((check) => <li key={check.label} data-done={check.done ? '' : undefined}><Icon name={check.done ? 'check' : 'plus'} size={14} />{check.label}</li>)}</ul>
          </div>
        </section>
      </aside>

      <div className="set-main">
        <header>
          <h1>{t('settings.hello', { name: shown.split(' ').at(-1) ?? shown })}</h1>
          <p>{t('settings.subtitle')}</p>
        </header>

        <Card icon="user" title={t('settings.profile')}>
          <form onSubmit={save_name} className="name-form">
            <label>{t('settings.name')}<input value={name} onChange={(event) => set_name(event.target.value)} maxLength={80} required autoComplete="name" /></label>
            <button type="submit" className="btn btn-primary" disabled={rename.busy || !name.trim() || name.trim() === profile.display_name}>{t('action.save')}</button>
          </form>
          {rename.status}
          <figure className="sample">
            <figcaption>{t('settings.preview')}</figcaption>
            <span className="sample-face" aria-hidden="true">{shown.charAt(0).toUpperCase()}</span>
            <p><strong>{shown}</strong>{t('settings.sample')}</p>
          </figure>
        </Card>

        <Card icon={theme === 'dark' ? 'moon' : 'sun'} title={t('settings.look')}>
          <div className="tiles" role="radiogroup" aria-label={t('theme.label')}>
            {(['light', 'dark'] as const).map((value) => (
              <button key={value} type="button" role="radio" aria-checked={theme === value} className="tile" onClick={() => smooth(() => set_theme(value))}>
                <span className={`mock mock-${value}`} aria-hidden="true"><i /><i /><i /><i /></span>
                <span className="tile-name"><Icon name={value === 'light' ? 'sun' : 'moon'} size={16} />{t(value === 'light' ? 'settings.light' : 'settings.dark')}</span>
              </button>
            ))}
          </div>
          <div className="tiles" role="radiogroup" aria-label={t('language.label')}>
            {LANGUAGES.map((item) => (
              <button key={item.code} type="button" role="radio" aria-checked={language === item.code} className="tile tile-lang" onClick={() => smooth(() => set_language(item.code))}>
                <b aria-hidden="true">{item.code === 'vi' ? 'Ắ' : 'Aa'}</b>
                <span className="tile-name">{item.name}<small>{item.code === 'vi' ? 'Chào bạn' : 'Hello there'}</small></span>
              </button>
            ))}
          </div>
          <p className="set-hint">{t('settings.look_hint')}</p>
        </Card>

        <Card icon="lock" title={t('settings.password')}>
          {methods.data?.has_password === false ? (
            <p className="set-hint">{t('settings.no_password')} <Link to="/forgot">{t('settings.send_link')}</Link></p>
          ) : (
            <form onSubmit={(event) => void save_password(event)}>
              <div className="pair">
                <label>{t('settings.current')}<input type={reveal ? 'text' : 'password'} value={current} onChange={(event) => set_current(event.target.value)} required autoComplete="current-password" /></label>
                <label>{t('settings.new')}<input type={reveal ? 'text' : 'password'} value={next} onChange={(event) => set_next(event.target.value)} required minLength={PASSWORD_MIN} maxLength={128} autoComplete="new-password" /></label>
              </div>
              <div className="meter" data-level={level} aria-hidden="true"><i /><i /><i /><i /></div>
              <p className="set-hint">{t('settings.password_hint', { n: PASSWORD_MIN })}</p>
              <div className="set-actions">
                <button type="submit" className="btn btn-primary btn-small" disabled={password.busy || !current || next.length < PASSWORD_MIN}>{t('settings.change')}</button>
                <button type="button" className="btn btn-ghost btn-small" aria-pressed={reveal} onClick={() => set_reveal((was) => !was)}><Icon name={reveal ? 'eyeoff' : 'eye'} size={16} />{t(reveal ? 'settings.hide' : 'settings.show')}</button>
                {password.status}
              </div>
            </form>
          )}
        </Card>

        <Card icon="key" title={t('settings.security')}>
          {methods.error && <ErrorNotice error={methods.error} retry={methods.reload} />}
          <ul className="links">
            {PROVIDERS.map((provider) => {
              const found = linked_to.get(provider.id)
              return (
                <li key={provider.id} data-on={found ? '' : undefined}>
                  <span className="link-mark">{provider.mark}</span>
                  <span className="link-name"><strong>{provider.name}</strong><small>{found ? (found.email ?? t('settings.linked')) : t('settings.not_linked')}</small></span>
                  {found && <button type="button" className="btn btn-ghost btn-small" disabled={linked.busy} onClick={() => void unlink(provider.id)}>{t('settings.unlink')}</button>}
                </li>
              )
            })}
          </ul>
          {linked.status}
          <div className="devices">
            <span>{t('settings.devices_hint')}</span>
            <button type="button" className="btn btn-ghost btn-small" disabled={devices.busy} onClick={() => void devices.run(() => api.post('/me/sessions/revoke-others'), t('settings.devices_done'))}><Icon name="logout" size={16} />{t('settings.devices')}</button>
            {devices.status}
          </div>
        </Card>

        {profile.can_enroll && (
          <Card icon="pen" title={t('menu.become')}>
            <p className="set-hint">{t('settings.terms')}</p>
            <label className="set-check"><input type="checkbox" checked={accepted} onChange={(event) => set_accepted(event.target.checked)} />{t('settings.accept')}</label>
            <div className="set-actions">
              <button type="button" className="btn btn-primary btn-small" disabled={!accepted || author.busy} onClick={() => void enroll()}>{t('menu.become')}</button>
              {author.status}
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
