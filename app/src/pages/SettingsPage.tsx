import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { Switcher } from '../components/Switcher'
import { ErrorNotice } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import { api, ApiError } from '../lib/api.client'
import { LANGUAGES, useI18n } from '../lib/i18n'
import { smooth } from '../lib/transition'
import './studio.css'
import './settings.css'

interface LoginMethods { has_password: boolean; providers: { provider: string; email?: string }[] }
const PROVIDERS: Record<string, string> = { google: 'Google', facebook: 'Facebook', kauth: 'KAuth' }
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

export function SettingsPage() {
  const { profile, refresh } = useSession()
  const { t, language, set_language } = useI18n()
  const { theme, set_theme } = useTheme()
  const navigate = useNavigate()
  const [name, set_name] = useState(profile?.display_name ?? '')
  const [current, set_current] = useState('')
  const [next, set_next] = useState('')
  const [accepted, set_accepted] = useState(false)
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

  return (
    <div className="my-posts settings">
      <header className="mine-head">
        <span className="mine-tile lg lg-strong" aria-hidden="true"><Icon name="gear" size={32} /></span>
        <div>
          <h1>{t('side.settings')}</h1>
          <p>{t('settings.subtitle')}</p>
        </div>
      </header>

      <div className="set-grid">
        <Card icon="user" title={t('settings.profile')}>
          <form onSubmit={save_name}>
            <label>{t('settings.name')}<input value={name} onChange={(event) => set_name(event.target.value)} maxLength={80} required autoComplete="name" /></label>
            <div className="set-actions">
              <button type="submit" className="btn btn-primary btn-small" disabled={rename.busy || !name.trim() || name.trim() === profile.display_name}>{t('action.save')}</button>
              {rename.status}
            </div>
          </form>
          <dl>
            <div><dt>{t('settings.handle')}</dt><dd><Link to={`/people/${profile.handle}`}>@{profile.handle}</Link></dd></div>
            <div><dt>Email</dt><dd>{profile.email}</dd></div>
            <div><dt>{t('settings.role')}</dt><dd>{t(`settings.role_${profile.role}`)}</dd></div>
          </dl>
        </Card>

        <Card icon={theme === 'dark' ? 'moon' : 'sun'} title={t('settings.look')}>
          <div className="set-row">
            <span>{t('language.label')}</span>
            <Switcher label={t('language.label')} value={language} on_change={(code) => smooth(() => set_language(code))} options={LANGUAGES.map((item) => ({ value: item.code, label: item.name, content: <span className="switcher-text">{item.short}</span> }))} />
          </div>
          <div className="set-row">
            <span>{t('theme.label')}</span>
            <Switcher label={t('theme.label')} value={theme} on_change={(value) => smooth(() => set_theme(value))} options={[
              { value: 'light', label: t('theme.to_light'), content: <Icon name="sun" size={17} /> },
              { value: 'dark', label: t('theme.to_dark'), content: <Icon name="moon" size={17} /> },
            ]} />
          </div>
          <p className="set-hint">{t('settings.look_hint')}</p>
        </Card>

        <Card icon="lock" title={t('settings.password')}>
          {methods.data?.has_password === false ? (
            <p className="set-hint">{t('settings.no_password')} <Link to="/forgot">{t('settings.send_link')}</Link></p>
          ) : (
            <form onSubmit={(event) => void save_password(event)}>
              <label>{t('settings.current')}<input type="password" value={current} onChange={(event) => set_current(event.target.value)} required autoComplete="current-password" /></label>
              <label>{t('settings.new')}<input type="password" value={next} onChange={(event) => set_next(event.target.value)} required minLength={PASSWORD_MIN} maxLength={128} autoComplete="new-password" /></label>
              <p className="set-hint">{t('settings.password_hint', { n: PASSWORD_MIN })}</p>
              <div className="set-actions">
                <button type="submit" className="btn btn-primary btn-small" disabled={password.busy || !current || next.length < PASSWORD_MIN}>{t('settings.change')}</button>
                {password.status}
              </div>
            </form>
          )}
        </Card>

        <Card icon="key" title={t('settings.security')}>
          {methods.error && <ErrorNotice error={methods.error} retry={methods.reload} />}
          {methods.data?.providers.map((item) => (
            <div key={item.provider} className="set-row">
              <span><strong>{PROVIDERS[item.provider] ?? item.provider}</strong>{item.email && <small>{item.email}</small>}</span>
              <button type="button" className="btn btn-ghost btn-small" disabled={linked.busy} onClick={() => void unlink(item.provider)}>{t('settings.unlink')}</button>
            </div>
          ))}
          {methods.data?.providers.length === 0 && <p className="set-hint">{t('settings.no_providers')}</p>}
          {linked.status}
          <p className="set-hint">{t('settings.devices_hint')}</p>
          <div className="set-actions">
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
