import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { ReasonDialog } from '../components/ReasonDialog'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { cap, useI18n } from '../hooks/useI18n'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import type { Page, Term } from '../lib/api.types'
import '../styles/posts.css'
import '../styles/comments.css'
import '../styles/users.css'

const slugify = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const ACTIONS = { created: 'Added', renamed: 'Renamed', deleted: 'Deleted', retired: 'Retired' } as const

interface Curation { name?: string; enabled: boolean; last_at?: string; changes: { action: keyof typeof ACTIONS; name: string; from?: string; reason: string }[] }

export function TaxonomyPage({ kind }: { kind: 'category' | 'tag' }) {
  const { t, locale } = useI18n()
  const { profile } = useSession()
  const admin = profile?.role === 'admin'
  const list = usePaged((cursor, signal) => api.get<Page<Term>>('/public/terms', { kind, cursor, limit: 50 }, signal), [kind])
  const curation = useAsync((signal) => api.get<Curation>(`/console/ai/terms/${kind}`, undefined, signal), [kind])
  const [state, set_state] = useState<Curation>()
  const [running, set_running] = useState(false)
  const [problem, set_problem] = useState<string>()
  const [name, set_name] = useState('')
  const [creating, set_creating] = useState(false)
  const [pending, set_pending] = useState<{ term: Term; status: 'active' | 'retired' }>()
  useEffect(() => { set_state(undefined); set_problem(undefined); set_name('') }, [kind])
  const seen = state ?? curation.data
  const ai = curation.data?.name ?? 'Kati'
  const slug = slugify(name)

  const failed = (failure: unknown) => set_problem(failure instanceof ApiError ? failure.message : 'Something went wrong.')
  const toggle = async () => {
    set_problem(undefined)
    try { set_state(await api.patch<Curation>(`/console/ai/terms/${kind}`, { enabled: !seen?.enabled })) } catch (failure) { failed(failure) }
  }
  const run = async () => {
    set_problem(undefined); set_running(true)
    try { set_state(await api.post<Curation>(`/console/ai/terms/${kind}/run`)); list.retry() } catch (failure) { failed(failure) } finally { set_running(false) }
  }
  const submit = (event: FormEvent) => { event.preventDefault(); if (slug) set_creating(true) }

  return (
    <div className="posts">
      <header className="posts-head"><h1>{kind === 'category' ? t('Categories') : t('Tags')}</h1></header>

      <section className="delegate lg lg-strong" data-on={seen?.enabled ? '' : undefined}>
        <span className="safety-face" aria-hidden="true">{ai.charAt(0)}</span>
        <div>
          <h2>{t('{name} looks after this list', { name: ai })}</h2>
          <p>{t('{name} adds, renames and removes entries on its own, every few hours. One that posts or followers use is retired instead of deleted.', { name: ai })}</p>
          {problem && <p role="alert">{t(problem)}</p>}
        </div>
        {admin && <button type="button" className="do do-main" onClick={() => void run()} disabled={running}>{running ? t('{name} is working…', { name: ai }) : t('Tidy up now')}</button>}
        <button type="button" role="switch" aria-checked={seen?.enabled ?? false} aria-label={t('{name} looks after this list', { name: ai })} disabled={!admin || !seen} onClick={() => void toggle()}><i /></button>
      </section>

      {seen && seen.changes.length > 0 && (
        <section className="curated lg">
          <h2>{t('Last changes by {name}', { name: ai })}{seen.last_at && <small>{new Date(seen.last_at).toLocaleString(locale)}</small>}</h2>
          <ul>{seen.changes.map((change, index) => (
            <li key={index}><b data-action={change.action}>{t(ACTIONS[change.action])}</b><span>{change.from ? `${change.from} → ${change.name}` : change.name}<small>{change.reason}</small></span></li>
          ))}</ul>
        </section>
      )}

      {admin && (
        <form className="finder lg" onSubmit={submit}>
          <label className="sr-only" htmlFor="term-name">{t('Name')}</label>
          <input id="term-name" placeholder={t('Add one yourself')} value={name} maxLength={60} onChange={(event) => set_name(event.target.value)} />
          {slug && <small>/{slug}</small>}
          <button type="submit" disabled={!slug}>{t('Create')}</button>
        </form>
      )}

      {list.items.length === 0 && list.loading && <Skeletons count={3} />}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      {!list.loading && !list.error && list.items.length === 0 && <Empty>{t('Nothing here yet. Create the first one above.')}</Empty>}
      <ul className="terms">
        {list.items.map((term, index) => (
          <li key={term.id} className="lg" data-state={term.status} style={{ '--n': index % 12 } as CSSProperties}>
            <span><strong>{term.name}</strong><small>/{term.slug}{term.status !== 'active' && ` · ${cap(t(term.status))}`}</small></span>
            {admin && <button type="button" className="do" onClick={() => set_pending({ term, status: term.status === 'active' ? 'retired' : 'active' })}>{term.status === 'active' ? t('Retire') : t('Reactivate')}</button>}
          </li>
        ))}
      </ul>
      {list.has_more && <button type="button" className="posts-more" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('Loading…') : t('Load more')}</button>}

      <ReasonDialog open={creating} title={kind === 'category' ? t('Create category') : t('Create tag')} confirm_label={t('Create')} summary={t('“{name}” at /{slug}. The slug cannot be changed later.', { name: name.trim(), slug })} on_cancel={() => set_creating(false)}
        on_confirm={async (reason) => { await api.post('/console/terms', { kind, name: name.trim(), slug, reason }); set_name(''); set_creating(false); list.retry() }} />
      <ReasonDialog open={pending !== undefined} title={t(pending?.status === 'retired' ? 'Retire “{name}”' : 'Reactivate “{name}”', { name: pending?.term.name ?? '' })} confirm_label={pending?.status === 'retired' ? t('Retire') : t('Reactivate')}
        summary={pending?.status === 'retired' ? t('Existing posts and links keep working. New posts can no longer use it.') : t('Authors can use it on new posts again.')} on_cancel={() => set_pending(undefined)}
        on_confirm={async (reason) => { if (!pending) return; await api.patch(`/console/terms/${pending.term.id}`, { status: pending.status, version: pending.term.version, reason }); set_pending(undefined); list.retry() }} />
    </div>
  )
}
