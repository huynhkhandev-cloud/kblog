import { useEffect, useState } from 'react'
import { KatiSafety, type Level } from '../components/KatiSafety'
import { ReasonDialog } from '../components/ReasonDialog'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useI18n } from '../hooks/useI18n'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import type { Settings } from '../lib/api.types'
import '../styles/posts.css'
import '../styles/comments.css'
import '../styles/users.css'
import '../styles/audit.css'

type Draft = Omit<Settings, 'version'>
type Suggestion = Partial<Pick<Draft, 'description' | 'registration_open' | 'comments_open'>>
interface SettingsSafety { name: string; level: Level | null; summary: string | null; suggestion: Suggestion }

const LABELS = { site_name: 'Site name', description: 'Description', registration_open: 'Registration is open', comments_open: 'Comments are open' } as const
const SWITCHES = [['registration_open', 'New readers can create an account.'], ['comments_open', 'Readers can comment on posts.']] as const

export function SettingsPage() {
  const { t, lang } = useI18n()
  const { profile } = useSession()
  const admin = profile?.role === 'admin'
  const loaded = useAsync((signal) => api.get<Settings>('/console/settings', undefined, signal), [])
  const safety = useAsync((signal) => api.get<SettingsSafety>('/console/ai/safety/settings', { lang }, signal), [lang], true)
  const [base, set_base] = useState<Settings>()
  const [draft, set_draft] = useState<Draft>()
  const [confirm, set_confirm] = useState(false)
  const [conflict, set_conflict] = useState(false)

  useEffect(() => { if (loaded.data) { set_base(loaded.data); set_draft({ ...loaded.data }) } }, [loaded.data])

  if (loaded.error) return <ErrorNotice error={loaded.error} retry={loaded.reload} />
  if (!base || !draft) return <Skeletons count={3} />

  const keys = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter((key) => draft[key] !== base[key])
  const shown = (value: string | boolean) => (typeof value === 'boolean' ? t(value ? 'On' : 'Off') : value)
  const invalid = draft.site_name.trim() === '' || draft.description.trim() === ''
  const name = safety.data?.name ?? 'Kati'
  // A suggestion only fills the form; saving still goes through the review below.
  const suggested = (Object.entries(safety.data?.suggestion ?? {}) as [keyof Suggestion, string | boolean][]).filter(([key, value]) => draft[key] !== value)

  return (
    <div className="posts">
      <header className="posts-head"><h1>{t('Site settings')}</h1></header>

      <KatiSafety name={name} loading={safety.loading} error={safety.error ? 'Something went wrong.' : undefined} reload={safety.reload} level={safety.data?.level ?? undefined} summary={safety.data?.summary}>
        {suggested.length > 0 && (
          <ul className="suggestions">
            {suggested.map(([key, value]) => (
              <li key={key}>
                <span><b>{t(LABELS[key])}</b>{shown(value)}</span>
                {admin && <button type="button" className="do do-main" onClick={() => set_draft({ ...draft, [key]: value })}>{t('Use this')}</button>}
              </li>
            ))}
          </ul>
        )}
      </KatiSafety>

      {conflict && <p className="notice error" role="alert">{t('Settings changed elsewhere. The latest values are loaded; review your edits and confirm again.')}</p>}
      <form className="settings" onSubmit={(event) => { event.preventDefault(); set_confirm(true) }}>
        <fieldset disabled={!admin}>
          <div className="settings-card lg">
            <label htmlFor="site_name">{t('Site name')}<small>{draft.site_name.length}/80</small></label>
            <input id="site_name" maxLength={80} value={draft.site_name} onChange={(event) => set_draft({ ...draft, site_name: event.target.value })} required />
            <label htmlFor="description">{t('Description')}<small>{draft.description.length}/240</small></label>
            <textarea id="description" rows={3} maxLength={240} value={draft.description} onChange={(event) => set_draft({ ...draft, description: event.target.value })} required />
          </div>
          {SWITCHES.map(([key, hint]) => (
            <div key={key} className="delegate lg" data-on={draft[key] ? '' : undefined}>
              <div><h2>{t(LABELS[key])}</h2><p>{t(hint)}</p></div>
              <button type="button" role="switch" aria-checked={draft[key]} aria-label={t(LABELS[key])} onClick={() => set_draft({ ...draft, [key]: !draft[key] })}><i /></button>
            </div>
          ))}
        </fieldset>
        {!admin && <p className="settings-note">{t('Only an admin can change this.')}</p>}
        {admin && (
          <div className="settings-save lg lg-strong">
            <span>{keys.length ? t('{count} changes not saved', { count: keys.length }) : t('Nothing changed yet.')}</span>
            {keys.length > 0 && <button type="button" className="do" onClick={() => set_draft({ ...base })}>{t('Undo')}</button>}
            <button type="submit" className="do do-main" disabled={keys.length === 0 || invalid}>{t('Review changes')}</button>
          </div>
        )}
      </form>

      <ReasonDialog open={confirm} title={t('Save settings')} confirm_label={t('Save')} summary={<ul>{keys.map((key) => <li key={key}>{t(LABELS[key])}: {shown(base[key])} → {shown(draft[key])}</li>)}</ul>} on_cancel={() => set_confirm(false)}
        on_confirm={async (reason) => {
          const body = { version: base.version, reason, ...Object.fromEntries(keys.map((key) => [key, key === 'site_name' || key === 'description' ? draft[key].trim() : draft[key]])) }
          try {
            const saved = await api.patch<Settings>('/console/settings', body)
            set_base(saved); set_draft({ ...saved }); set_conflict(false); set_confirm(false); safety.reload()
          } catch (failure) {
            if (failure instanceof ApiError && failure.status === 409) {
              const latest = await api.get<Settings>('/console/settings')
              set_base(latest); set_conflict(true); set_confirm(false)
              return
            }
            throw failure
          }
        }} />
    </div>
  )
}
