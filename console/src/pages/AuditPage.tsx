import { useState } from 'react'
import { ListShell } from '../components/ListShell'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { AuditEvent, Page } from '../lib/api.types'
import { useI18n } from '../hooks/useI18n'

export function AuditPage() {
  const { t } = useI18n()
  const [actor, set_actor] = useState('')
  const [action, set_action] = useState('')
  const list = usePaged((cursor, signal) => api.get<Page<AuditEvent>>('/console/audit', { actor_id: actor || undefined, action: action || undefined, cursor }, signal), [actor, action])
  const [open, set_open] = useState<string>()
  return (
    <div className="stack">
      <h1>{t('Audit history')}</h1>
      <form className="row" onSubmit={(event) => event.preventDefault()}>
        <div className="field"><label htmlFor="actor">{t('Actor ID')}</label><input id="actor" value={actor} onChange={(event) => set_actor(event.target.value.trim())} /></div>
        <div className="field"><label htmlFor="action">{t('Action')}</label><input id="action" value={action} onChange={(event) => set_action(event.target.value.trim())} placeholder={t('e.g. change_account')} /></div>
        {(actor || action) && <button type="button" className="btn btn-ghost btn-small" onClick={() => { set_actor(''); set_action('') }}>{t('Clear filters')}</button>}
      </form>
      <ListShell {...list} key_of={(event) => event.id} empty={t('No events match.')} row={(event) => (
        <div className="grow">
          <button type="button" className="btn btn-ghost btn-small" aria-expanded={open === event.id} onClick={() => set_open(open === event.id ? undefined : event.id)}>{event.action}</button>{' '}
          <span className="hint">{event.created_at.replace('T', ' ').slice(0, 19)} UTC · {t('actor {id}', { id: event.actor_id })} · {t(event.target_type)} {event.target_id}</span>
          {open === event.id && (
            <dl style={{ margin: '10px 0 0' }}>
              <dt className="muted">{t('Reason')}</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{event.reason}</dd>
              <dt className="muted">{t('Result')}</dt><dd style={{ margin: 0 }}>{event.result}</dd>
              <dt className="muted">{t('Request ID')}</dt><dd style={{ margin: 0 }}><code>{event.request_id}</code> <button type="button" className="btn btn-ghost btn-small" onClick={() => void navigator.clipboard.writeText(event.request_id)}>{t('Copy')}</button></dd>
            </dl>
          )}
        </div>
      )} />
    </div>
  )
}
