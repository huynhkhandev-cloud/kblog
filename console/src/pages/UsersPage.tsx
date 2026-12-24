import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListShell, StatusTabs } from '../components/ListShell'
import { ReasonDialog } from '../components/ReasonDialog'
import { useSession } from '../hooks/useSession'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { Account, Page, Profile } from '../lib/api.types'

const FILTERS = ['all', 'pending', 'active', 'suspended'] as const
const ROLES: Profile['role'][] = ['reader', 'author', 'editor', 'admin']

export function UsersPage() {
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

  const changes = edit ? [edit.role !== edit.account.role && `role ${edit.account.role} → ${edit.role}`, edit.status !== edit.account.status && `status ${edit.account.status} → ${edit.status}`].filter(Boolean) : []

  return (
    <div className="stack">
      <h1>User access</h1>
      <StatusTabs label="Account state" value={status} options={FILTERS} on_change={set_status} />
      <form className="row" onSubmit={(event) => { event.preventDefault(); set_email(typed.trim()) }}>
        <label className="sr-only" htmlFor="email-search">Exact email</label>
        <input id="email-search" className="search-input" style={{ maxWidth: 340 }} type="email" placeholder="Find by exact email" value={typed} onChange={(event) => set_typed(event.target.value)} />
        <button type="submit" className="btn btn-ghost btn-small">Search</button>
        {email && <button type="button" className="btn btn-ghost btn-small" onClick={() => { set_typed(''); set_email('') }}>Clear</button>}
      </form>
      <ListShell {...list} items={shown} key_of={(account) => account.id} empty="No accounts match." row={(account) => (
        <>
          <span className={`status ${account.status === 'active' ? 'published' : account.status === 'suspended' ? 'hidden' : ''}`}>{account.status}</span>
          <span className="grow">{account.display_name} <span className="hint">@{account.handle}</span><span className="hint" style={{ display: 'block' }}>{account.email} · {account.role} · joined {account.created_at.slice(0, 10)}</span></span>
          {account.status === 'pending' || account.id === profile?.id
            ? <span className="hint">{account.id === profile?.id ? 'You' : 'Pending'}: read-only</span>
            : <button type="button" className="btn btn-ghost btn-small" onClick={() => navigate(`/users/${account.id}`)}>Change access</button>}
        </>
      )} />
      <ReasonDialog open={edit !== undefined && changes.length > 0 || edit !== undefined} title={`Change access for @${edit?.account.handle ?? ''}`} confirm_label="Apply change"
        summary={edit && (
          <div className="stack">
            <div className="field"><label htmlFor="role">Role</label><select id="role" value={edit.role} onChange={(event) => set_edit({ ...edit, role: event.target.value as Profile['role'] })}>{ROLES.map((role) => <option key={role} value={role}>{role}</option>)}</select></div>
            <div className="field"><label htmlFor="acct-status">Status</label><select id="acct-status" value={edit.status} onChange={(event) => set_edit({ ...edit, status: event.target.value as 'active' | 'suspended' })}><option value="active">active</option><option value="suspended">suspended</option></select></div>
            <p>{changes.length ? `Change: ${changes.join(', ')}. Their sessions are ended and sign in again with the new access.` : 'Nothing changed yet.'}</p>
          </div>
        )}
        on_cancel={close_edit}
        on_confirm={async (reason) => {
          if (!edit || changes.length === 0) throw new Error('Choose a change first.')
          const body = { version: edit.account.version, reason, ...(edit.role !== edit.account.role && { role: edit.role }), ...(edit.status !== edit.account.status && { status: edit.status }) }
          const updated = await api.patch<Account>(`/console/users/${edit.account.id}`, body)
          set_rows((current) => ({ ...current, [updated.id]: updated }))
          close_edit()
        }} />
    </div>
  )
}
