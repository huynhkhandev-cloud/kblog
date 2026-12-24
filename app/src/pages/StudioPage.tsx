import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useI18n } from '../lib/i18n'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { usePaged } from '../hooks/usePaged'
import { api, ApiError } from '../lib/api.client'
import type { OwnStatus, OwnSummary, Page } from '../lib/api.types'

const STATUSES: Array<OwnStatus | ''> = ['', 'draft', 'published', 'archived', 'hidden']

export function StudioPage() {
  const { date } = useI18n()
  const [status, set_status] = useState<OwnStatus | ''>('')
  const list = usePaged((cursor, signal) => api.get<Page<OwnSummary>>('/me/posts', { status: status || undefined, cursor }, signal), [status])
  const [error, set_error] = useState<ApiError>()
  const [pending, set_pending] = useState<OwnSummary>()
  const navigate = useNavigate()

  const archive = async (post: OwnSummary) => {
    try {
      await api.post(`/me/posts/${post.id}/archive`, { version: post.version })
      list.retry()
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    }
  }
  const remove = async (post: OwnSummary) => {
    set_pending(undefined)
    try {
      await api.delete(`/me/posts/${post.id}`, { version: post.version })
      list.remove((item) => item.id === post.id)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    }
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>My posts</h1>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/studio/new')}>New post</button>
      </div>
      <div className="row" role="group" aria-label="Filter by status">
        {STATUSES.map((value) => (
          <button key={value || 'all'} type="button" className={value === status ? 'btn btn-primary btn-small' : 'btn btn-ghost btn-small'} aria-pressed={value === status} onClick={() => set_status(value)}>{value || 'All'}</button>
        ))}
      </div>
      {error && <ErrorNotice error={error} retry={() => { set_error(undefined); list.retry() }} />}
      {list.items.length === 0 && list.loading && <Skeletons count={1} />}
      {list.items.length === 0 && !list.loading && !list.error && <Empty>No posts here yet. <Link to="/studio/new">Write your first one.</Link></Empty>}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      <ul className="table-list" style={{ listStyle: 'none', padding: 0 }}>
        {list.items.map((post) => (
          <li key={post.id} className="table-row">
            <span className={`status ${post.status}`}>{post.status}</span>
            <span className="grow">
              {post.status === 'hidden' ? <span>{post.title || 'Untitled'}</span> : <Link to={`/studio/${post.id}`}>{post.title || 'Untitled'}</Link>}
              <span className="hint" style={{ display: 'block' }}>Saved {date(post.updated_at)}</span>
            </span>
            {post.status === 'published' && post.slug && <Link className="btn btn-ghost btn-small" to={`/posts/${post.slug}`}>View live</Link>}
            {post.status === 'published' && <button type="button" className="btn btn-ghost btn-small" onClick={() => void archive(post)}>Archive</button>}
            {post.status !== 'hidden' && <button type="button" className="btn btn-danger btn-small" onClick={() => set_pending(post)}>Delete</button>}
          </li>
        ))}
      </ul>
      {list.has_more && <button type="button" className="btn btn-ghost" onClick={list.load_more} disabled={list.loading}>Load more</button>}
      <dialog ref={(node) => { if (node && pending && !node.open) node.showModal(); if (node && !pending && node.open) node.close() }} onClose={() => set_pending(undefined)}>
        <h3>Delete “{pending?.title || 'Untitled'}”?</h3>
        <p className="muted">This cannot be undone.</p>
        <div className="row">
          <button type="button" className="btn btn-danger" onClick={() => pending && void remove(pending)}>Delete</button>
          <button type="button" className="btn btn-ghost" onClick={() => set_pending(undefined)}>Cancel</button>
        </div>
      </dialog>
    </div>
  )
}
