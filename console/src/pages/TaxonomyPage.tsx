import { useState, type FormEvent } from 'react'
import { Field } from '../components/Field'
import { ListShell } from '../components/ListShell'
import { ReasonDialog } from '../components/ReasonDialog'
import { usePaged } from '../hooks/usePaged'
import { api, ApiError } from '../lib/api.client'
import type { Page, Term } from '../lib/api.types'

const slugify = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

export function TaxonomyPage({ kind }: { kind: 'category' | 'tag' }) {
  const list = usePaged((cursor, signal) => api.get<Page<Term>>('/public/terms', { kind, cursor, limit: 50 }, signal), [kind])
  const [name, set_name] = useState('')
  const [slug, set_slug] = useState('')
  const [slug_touched, set_slug_touched] = useState(false)
  const [creating, set_creating] = useState(false)
  const [error, set_error] = useState<ApiError>()
  const [pending, set_pending] = useState<{ term: Term; status: 'active' | 'retired' }>()
  const [reason_for_create, set_reason_for_create] = useState(false)

  const submit = (event: FormEvent) => { event.preventDefault(); set_reason_for_create(true) }
  const create = async (reason: string) => {
    set_creating(true); set_error(undefined)
    try {
      await api.post('/console/terms', { kind, name: name.trim(), slug, reason })
      set_name(''); set_slug(''); set_slug_touched(false); set_reason_for_create(false)
      list.retry()
    } catch (failure) {
      set_reason_for_create(false)
      set_error(failure instanceof ApiError ? failure : undefined)
    } finally { set_creating(false) }
  }

  return (
    <div className="stack">
      <h1>{kind === 'category' ? 'Categories' : 'Tags'}</h1>
      <form className="row" onSubmit={submit} style={{ alignItems: 'flex-start' }}>
        <Field label="Name" name="name" value={name} onChange={(event) => { set_name(event.target.value); if (!slug_touched) set_slug(slugify(event.target.value)) }} error={error} required />
        <Field label="Slug (permanent)" name="slug" hint={slug ? `/${kind === 'category' ? 'categories' : 'tags'}/${slug}` : undefined} value={slug} onChange={(event) => { set_slug_touched(true); set_slug(slugify(event.target.value)) }} error={error} required autoFocus={error?.code === 'slug_taken'} />
        <div style={{ paddingTop: 28 }}><button type="submit" className="btn btn-primary" disabled={creating || !name.trim() || !slug}>Create</button></div>
      </form>
      {error && <p className="field-error" role="alert">{error.code === 'slug_taken' ? 'That slug is already used. Choose another.' : error.message}</p>}
      <ListShell {...list} key_of={(term) => term.id} empty="Nothing here yet. Create the first one above." row={(term) => (
        <>
          <span className={`status ${term.status === 'active' ? 'published' : ''}`}>{term.status}</span>
          <span className="grow">{term.name} <span className="hint">/{term.slug}</span></span>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => set_pending({ term, status: term.status === 'active' ? 'retired' : 'active' })}>{term.status === 'active' ? 'Retire' : 'Reactivate'}</button>
        </>
      )} />
      <ReasonDialog open={reason_for_create} title={`Create ${kind}`} confirm_label="Create" summary={`“${name.trim()}” at /${slug}. The slug cannot be changed later.`} on_cancel={() => set_reason_for_create(false)} on_confirm={create} />
      <ReasonDialog open={pending !== undefined} title={pending?.status === 'retired' ? `Retire “${pending.term.name}”` : `Reactivate “${pending?.term.name ?? ''}”`} confirm_label={pending?.status === 'retired' ? 'Retire' : 'Reactivate'}
        summary={pending?.status === 'retired' ? 'Existing posts and links keep working. New posts can no longer use it.' : 'Authors can use it on new posts again.'} on_cancel={() => set_pending(undefined)}
        on_confirm={async (reason) => { if (!pending) return; await api.patch(`/console/terms/${pending.term.id}`, { status: pending.status, version: pending.term.version, reason }); set_pending(undefined); list.retry() }} />
    </div>
  )
}
