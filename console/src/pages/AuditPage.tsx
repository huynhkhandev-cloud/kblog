import { useState, type CSSProperties } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { KatiSafety, type Level } from '../components/KatiSafety'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { useI18n } from '../hooks/useI18n'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { AuditEvent, Page } from '../lib/api.types'
import '../styles/posts.css'
import '../styles/users.css'
import '../styles/audit.css'

const ACTIONS: Record<string, [string, IconName]> = {
  decide_report: ['Decided a report', 'flag'], decide_post: ['Moderated a post', 'posts'], decide_comment: ['Moderated a comment', 'comment'],
  change_account: ['Changed access', 'users'], create_term: ['Added a term', 'tag'], change_term: ['Changed a term', 'tag'], delete_term: ['Deleted a term', 'tag'],
  update_settings: ['Changed settings', 'gear'], set_ai_delegation: ['Set AI delegation', 'spark'], set_ai_curation: ['Set AI management', 'spark'],
}

interface AuditSafety { name: string; level: Level | null; summary: string | null; notes: string[]; actors: Record<string, string> }

export function AuditPage() {
  const { t, lang, locale } = useI18n()
  const [actor, set_actor] = useState('')
  const [action, set_action] = useState('')
  const list = usePaged((cursor, signal) => api.get<Page<AuditEvent>>('/console/audit', { actor_id: actor || undefined, action: action || undefined, cursor }, signal), [actor, action])
  const safety = useAsync((signal) => api.get<AuditSafety>('/console/ai/safety/audit', { lang }, signal), [lang], true)
  const name = safety.data?.name ?? 'Kati'
  const who = (id: string) => safety.data?.actors[id] ?? id.slice(-6)
  const label = (code: string) => (ACTIONS[code] ? t(ACTIONS[code][0]) : code)
  const days = new Map<string, AuditEvent[]>()
  for (const event of list.items) {
    const day = new Date(event.created_at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
    days.set(day, [...(days.get(day) ?? []), event])
  }

  return (
    <div className="posts">
      <header className="posts-head"><h1>{t('Audit history')}</h1></header>

      <KatiSafety name={name} loading={safety.loading} error={safety.error ? 'Something went wrong.' : undefined} reload={safety.reload} level={safety.data?.level ?? undefined} summary={safety.data?.summary}>
        {safety.data && safety.data.notes.length > 0 && <ul className="audit-notes">{safety.data.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      </KatiSafety>

      <div className="audit-filters" role="group" aria-label={t('Action')}>
        {['', ...Object.keys(ACTIONS)].map((code) => <button key={code} type="button" className="do" aria-pressed={action === code} onClick={() => set_action(code)}>{code ? label(code) : t('Everything')}</button>)}
      </div>
      {actor && <button type="button" className="do audit-actor" onClick={() => set_actor('')}><Icon name="close" size={14} />{t('Only {name}', { name: who(actor) })}</button>}

      {list.items.length === 0 && list.loading && <Skeletons count={5} />}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      {!list.loading && !list.error && list.items.length === 0 && <Empty>{t('No events match.')}</Empty>}
      {[...days].map(([day, events]) => (
        <section key={day} className="audit-day">
          <h2>{day}</h2>
          <ol className="lg">
            {events.map((event, index) => (
              <li key={event.id} style={{ '--n': index % 12 } as CSSProperties}>
                <i aria-hidden="true"><Icon name={ACTIONS[event.action]?.[1] ?? 'clock'} size={17} /></i>
                <details>
                  <summary>
                    <span><span><strong>{label(event.action)}</strong> · {who(event.actor_id)}</span><small>{event.reason}</small></span>
                    <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</time>
                  </summary>
                  <dl>
                    <dt>{t('Reason')}</dt><dd>{event.reason}</dd>
                    <dt>{t('Target')}</dt><dd>{t(event.target_type)} · <code>{event.target_id}</code></dd>
                    <dt>{t('Result')}</dt><dd>{event.result}</dd>
                    <dt>{t('Request ID')}</dt><dd><code>{event.request_id}</code></dd>
                  </dl>
                  <button type="button" className="do" onClick={() => set_actor(event.actor_id)}>{t('Only {name}', { name: who(event.actor_id) })}</button>
                  <button type="button" className="do" onClick={() => void navigator.clipboard.writeText(event.request_id)}>{t('Copy')}</button>
                </details>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {list.has_more && <button type="button" className="posts-more" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('Loading…') : t('Load more')}</button>}
    </div>
  )
}
