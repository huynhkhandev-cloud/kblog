import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListShell, StatusTabs } from '../components/ListShell'
import { ReasonDialog } from '../components/ReasonDialog'
import { useSession } from '../hooks/useSession'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, ApiError } from '../lib/api.client'
import type { Account, Page, Profile } from '../lib/api.types'
import { useI18n } from '../hooks/useI18n'

const FILTERS = ['all', 'pending', 'active', 'suspended'] as const
const ROLES: Profile['role'][] = ['reader', 'author', 'editor', 'admin']

export function UsersPage() {
  const { t } = useI18n()
  const { profile } = useSession()
  const { id } = useParams()
  const navigate = useNavigate()
  const [status, set_status] = useState<(typeof FILTERS)[number]>('all')
  const [email, set_email] = useState('')
  const [typed, set_typed] = useState('')
  const list = usePaged((cursor, signal) => api.get<Page<Account>>('/console/users', { status: status === 'all' ? undefined : status, email: email || undefined, cursor }, signal), [status, email])
  const [edit, set_edit] = useState<{ account: Account; role: Profile['role']; status: 'active' | 'suspended' }>()
  const [rows, set_rows] = useState<Record<string, Account>>({})
  // A deep link /users/:id loads that account and opens its change dialog; closing it returns to the list.
  const target = useAsync((signal) => (id ? api.get<Account>(`/console/users/${id}`, undefined, signal) : Promise.resolve(undefined)), [id])
  useEffect(() => {
    const account = target.data
    if (account && id === account.id && account.status !== 'pending' && account.id !== profile?.id) set_edit({ account, role: account.role, status: account.status as 'active' | 'suspended' })
  }, [target.data, id, profile?.id])
  const close_edit = () => { set_edit(undefined); if (id) navigate('/users') }
  const shown = list.items.map((item) => rows[item.id] ?? item)

  const changes = edit ? [edit.role !== edit.account.role && `${t('role')} ${t(edit.account.role)} → ${t(edit.role)}`, edit.status !== edit.account.status && `${t('status')} ${t(edit.account.status)} → ${t(edit.status)}`].filter(Boolean) : []

  return (
    <div className="stack">
      <h1>{t('User access')}</h1>
      <StatusTabs label={t('Account state')} value={status} options={FILTERS} on_change={set_status} />
      <form className="row" onSubmit={(event) => { event.preventDefault(); set_email(typed.trim()) }}>
        <label className="sr-only" htmlFor="email-search">{t('Exact email')}</label>
        <input id="email-search" className="search-input" style={{ maxWidth: 340 }} type="email" placeholder={t('Find by exact email')} value={typed} onChange={(event) => set_typed(event.target.value)} />
        <button type="submit" className="btn btn-ghost btn-small">{t('Search')}</button>
        {email && <button type="button" className="btn btn-ghost btn-small" onClick={() => { set_typed(''); set_email('') }}>{t('Clear')}</button>}
      </form>
      <ListShell {...list} items={shown} key_of={(account) => account.id} empty={t('No accounts match.')} row={(account) => (
        <>
          <span className={`status ${account.status === 'active' ? 'published' : account.status === 'suspended' ? 'hidden' : ''}`}>{t(account.status)}</span>
          <span className="grow">{account.display_name} <span className="hint">@{account.handle}</span><span className="hint" style={{ display: 'block' }}>{account.email} · {t(account.role)} · {t('joined {date}', { date: account.created_at.slice(0, 10) })}</span></span>
          {account.status === 'pending' || account.id === profile?.id
            ? <span className="hint">{account.id === profile?.id ? t('You') : t('Pending')}: {t('read-only')}</span>
            : <button type="button" className="btn btn-ghost btn-small" onClick={() => navigate(`/users/${account.id}`)}>{t('Change access')}</button>}
        </>
      )} />
      <ReasonDialog open={edit !== undefined && changes.length > 0 || edit !== undefined} title={t('Change access for @{handle}', { handle: edit?.account.handle ?? '' })} confirm_label={t('Apply change')}
        summary={edit && (
          <div className="stack">
            <div className="field"><label htmlFor="role">{t('Role')}</label><select id="role" value={edit.role} onChange={(event) => set_edit({ ...edit, role: event.target.value as Profile['role'] })}>{ROLES.map((role) => <option key={role} value={role}>{t(role)}</option>)}</select></div>
            <div className="field"><label htmlFor="acct-status">{t('Status')}</label><select id="acct-status" value={edit.status} onChange={(event) => set_edit({ ...edit, status: event.target.value as 'active' | 'suspended' })}><option value="active">{t('active')}</option><option value="suspended">{t('suspended')}</option></select></div>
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
