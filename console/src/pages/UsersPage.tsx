import { useEffect, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { KatiSafety, type Level } from '../components/KatiSafety'
import { ReasonDialog } from '../components/ReasonDialog'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { cap, useI18n } from '../hooks/useI18n'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import type { Account, Page, Profile } from '../lib/api.types'
import '../styles/posts.css'
import '../styles/comments.css'
import '../styles/users.css'

const FILTERS = ['all', 'pending', 'active', 'suspended'] as const
const ROLES: Profile['role'][] = ['reader', 'author', 'editor', 'admin']
const ACCESS = ['active', 'suspended'] as const

interface Review { id: string; name: string; handle: string; level: Level; suggest: 'none' | 'watch' | 'suspend'; reason: string; posts: number; comments: number; hidden: number; reports: number }
interface AccountSafety { name: string; judged: boolean; accounts: Review[] }
interface Edit { account: Account; role: Profile['role']; status: 'active' | 'suspended'; reason: string }

export function UsersPage() {
  const { t, lang } = useI18n()
  const { profile } = useSession()
  const { id } = useParams()
  const navigate = useNavigate()
  const [status, set_status] = useState<(typeof FILTERS)[number]>('all')
  const [email, set_email] = useState('')
  const [typed, set_typed] = useState('')
  const list = usePaged((cursor, signal) => api.get<Page<Account>>('/console/users', { status: status === 'all' ? undefined : status, email: email || undefined, cursor }, signal), [status, email])
  const safety = useAsync((signal) => api.get<AccountSafety>('/console/ai/safety/users', { lang }, signal), [lang], true)
  const [edit, set_edit] = useState<Edit>()
  const [rows, set_rows] = useState<Record<string, Account>>({})
  const admin = profile?.role === 'admin'
  const name = safety.data?.name ?? 'Kati'
  const reviews = new Map(safety.data?.accounts.map((review) => [review.id, review]))
  const flagged = safety.data?.accounts.filter((review) => review.level !== 'safe') ?? []
  const note = (review?: Review) => (review && review.suggest === 'suspend' ? `${name}: ${review.reason}` : '')

  // A deep link /users/:id loads that account and opens its change dialog; closing it returns to the list.
  const target = useAsync((signal) => (id ? api.get<Account>(`/console/users/${id}`, undefined, signal) : Promise.resolve(undefined)), [id])
  useEffect(() => {
    const account = target.data
    if (!admin || !account || id !== account.id || account.status === 'pending' || account.id === profile?.id) return
    set_edit({ account, role: account.role, status: account.status as Edit['status'], reason: '' })
  }, [target.data, id, profile?.id, admin])
  const close_edit = () => { set_edit(undefined); if (id) navigate('/users') }
  const open_edit = (account: Account, suspend: boolean) => set_edit({ account, role: account.role, status: suspend ? 'suspended' : (account.status as Edit['status']), reason: suspend ? note(reviews.get(account.id)) : '' })
  const shown = list.items.map((item) => rows[item.id] ?? item)
  const changes = edit ? [edit.role !== edit.account.role && `${t('role')} ${t(edit.account.role)} → ${t(edit.role)}`, edit.status !== edit.account.status && `${t('status')} ${t(edit.account.status)} → ${t(edit.status)}`].filter(Boolean) : []

  return (
    <div className="posts">
      <header className="posts-head">
        <h1>{t('User access')}</h1>
        <div className="states lg-track" role="group" aria-label={t('Account state')}>
          {FILTERS.map((option) => <button key={option} type="button" className={status === option ? 'lg-thumb' : undefined} aria-pressed={status === option} onClick={() => set_status(option)}>{cap(t(option))}</button>)}
        </div>
      </header>

      <form className="finder lg" onSubmit={(event) => { event.preventDefault(); set_email(typed.trim()) }}>
        <Icon name="search" size={18} />
        <label className="sr-only" htmlFor="email-search">{t('Exact email')}</label>
        <input id="email-search" type="email" placeholder={t('Find by exact email')} value={typed} onChange={(event) => set_typed(event.target.value)} />
        {email && <button type="button" onClick={() => { set_typed(''); set_email('') }}>{t('Clear')}</button>}
        <button type="submit">{t('Search')}</button>
      </form>

      <KatiSafety name={name} loading={safety.loading} error={safety.error ? 'Something went wrong.' : undefined} reload={safety.reload}
        level={safety.data?.judged ? (flagged.some((review) => review.level === 'risk') ? 'risk' : flagged.length ? 'watch' : 'safe') : undefined}
        summary={safety.data?.judged ? (flagged.length ? t('{count} accounts need a look.', { count: flagged.length }) : t('Nothing worrying among the {count} accounts I read.', { count: safety.data.accounts.length })) : null}>
        {flagged.length > 0 && (
          <ul className="warnings">
            {flagged.map((review) => (
              <li key={review.id} data-level={review.level === 'risk' ? 'high' : 'watch'}>
                <a href={`/users/${review.id}`} onClick={(event) => { event.preventDefault(); navigate(`/users/${review.id}`) }}>
                  <i aria-hidden="true" />
                  <span>{review.name} @{review.handle}<small>{review.reason}</small><small>{t('{posts} posts · {comments} comments · {hidden} hidden · {reports} reports', { posts: review.posts, comments: review.comments, hidden: review.hidden, reports: review.reports })}</small></span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </KatiSafety>

      {list.items.length === 0 && list.loading && <Skeletons count={4} />}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      {!list.loading && !list.error && shown.length === 0 && <Empty>{t('No accounts match.')}</Empty>}
      <ul className="people">
        {shown.map((account, index) => {
          const review = reviews.get(account.id)
          const locked = account.status === 'pending' || account.id === profile?.id
          return (
            <li key={account.id} className="lg" data-level={review && review.level !== 'safe' ? (review.level === 'risk' ? 'high' : 'watch') : undefined} style={{ '--n': index % 12 } as CSSProperties}>
              <i aria-hidden="true">{account.display_name.charAt(0).toUpperCase()}</i>
              <div>
                <strong>{account.display_name} <small>@{account.handle}</small></strong>
                <small>{account.email} · {t('joined {date}', { date: account.created_at.slice(0, 10) })}</small>
                <p><span>{cap(t(account.role))}</span><span data-state={account.status}>{cap(t(account.status))}</span>{account.id === profile?.id && <span>{t('You')}</span>}</p>
                {review && review.level !== 'safe' && <p className="people-note"><b>{name}</b> {review.reason}</p>}
              </div>
              {admin && !locked && (
                <div className="people-acts">
                  {review?.suggest === 'suspend' && account.status === 'active' && <button type="button" className="do do-main" onClick={() => open_edit(account, true)}><Icon name="lock" size={15} />{t('Suspend')}</button>}
                  <button type="button" className="do" onClick={() => open_edit(account, false)}>{t('Change access')}</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {list.has_more && <button type="button" className="posts-more" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('Loading…') : t('Load more')}</button>}

      <ReasonDialog open={edit !== undefined} title={t('Change access for @{handle}', { handle: edit?.account.handle ?? '' })} confirm_label={t('Apply change')} suggested_reason={edit?.reason.slice(0, 500)}
        summary={edit && (
          <div className="access">
            <fieldset><legend>{t('Role')}</legend><div>{ROLES.map((role) => <button key={role} type="button" aria-pressed={edit.role === role} onClick={() => set_edit({ ...edit, role })}>{cap(t(role))}</button>)}</div></fieldset>
            <fieldset><legend>{t('Status')}</legend><div>{ACCESS.map((value) => <button key={value} type="button" aria-pressed={edit.status === value} onClick={() => set_edit({ ...edit, status: value })}>{cap(t(value))}</button>)}</div></fieldset>
            <p>{changes.length ? t('Change: {changes}. Their sessions are ended and sign in again with the new access.', { changes: changes.join(', ') }) : t('Nothing changed yet.')}</p>
          </div>
        )}
        on_cancel={close_edit}
        on_confirm={async (reason) => {
          if (!edit || changes.length === 0) throw new ApiError(400, 'NO_CHANGE', 'Choose a change first.')
          const body = { version: edit.account.version, reason, ...(edit.role !== edit.account.role && { role: edit.role }), ...(edit.status !== edit.account.status && { status: edit.status }) }
          const updated = await api.patch<Account>(`/console/users/${edit.account.id}`, body)
          set_rows((current) => ({ ...current, [updated.id]: updated }))
          close_edit()
        }} />
    </div>
  )
}
