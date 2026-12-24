import { useEffect, useState } from 'react'
import { Field } from '../components/Field'
import { ReasonDialog } from '../components/ReasonDialog'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { api, ApiError } from '../lib/api.client'
import type { Settings } from '../lib/api.types'
import { useI18n } from '../hooks/useI18n'

type Draft = Omit<Settings, 'version'>

export function SettingsPage() {
  const { t } = useI18n()
  const loaded = useAsync((signal) => api.get<Settings>('/console/settings', undefined, signal), [])
  const [base, set_base] = useState<Settings>()
  const [draft, set_draft] = useState<Draft>()
  const [confirm, set_confirm] = useState(false)
  const [conflict, set_conflict] = useState(false)

  useEffect(() => { if (loaded.data) { set_base(loaded.data); set_draft({ ...loaded.data }) } }, [loaded.data])

  if (loaded.error) return <ErrorNotice error={loaded.error} retry={loaded.reload} />
  if (!base || !draft) return <Skeletons count={1} />

  const keys = (['site_name', 'description', 'registration_open', 'comments_open'] as const).filter((key) => draft[key] !== base[key])
  const summary = keys.map((key) => `${t({ site_name: 'Site name', description: 'Description', registration_open: 'Registration is open', comments_open: 'Comments are open' }[key])}: ${String(base[key])} → ${String(draft[key])}`)
  const invalid = draft.site_name.trim() === '' || draft.description.trim() === ''

  return (
    <div className="stack">
      <h1>{t('Site settings')}</h1>
      {conflict && <p className="notice error" role="alert">{t('Settings changed elsewhere. The latest values are loaded; review your edits and confirm again.')}</p>}
      <form className="stack" onSubmit={(event) => { event.preventDefault(); set_confirm(true) }}>
        <Field label={t('Site name')} name="site_name" maxLength={80} value={draft.site_name} onChange={(event) => set_draft({ ...draft, site_name: event.target.value })} required />
        <Field label={t('Description')} name="description" maxLength={240} value={draft.description} onChange={(event) => set_draft({ ...draft, description: event.target.value })} required />
        <label className="row"><input type="checkbox" checked={draft.registration_open} onChange={(event) => set_draft({ ...draft, registration_open: event.target.checked })} /> {t('Registration is open')}</label>
        <label className="row"><input type="checkbox" checked={draft.comments_open} onChange={(event) => set_draft({ ...draft, comments_open: event.target.checked })} /> {t('Comments are open')}</label>
        <div><button type="submit" className="btn btn-primary" disabled={keys.length === 0 || invalid}>{t('Review changes')}</button></div>
      </form>
      <ReasonDialog open={confirm} title={t('Save settings')} confirm_label={t('Save')} summary={<ul>{summary.map((line) => <li key={line}>{line}</li>)}</ul>} on_cancel={() => set_confirm(false)}
        on_confirm={async (reason) => {
          const body = { version: base.version, reason, ...Object.fromEntries(keys.map((key) => [key, key === 'site_name' || key === 'description' ? draft[key].trim() : draft[key]])) }
          try {
            const saved = await api.patch<Settings>('/console/settings', body)
            set_base(saved); set_draft({ ...saved }); set_conflict(false); set_confirm(false)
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
