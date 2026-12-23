import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ListShell, StatusTabs } from '../components/ListShell'
import { ReasonDialog } from '../components/ReasonDialog'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { Page, StaffPost, StaffPostRow } from '../lib/api.types'

const STATES = ['published', 'hidden', 'archived'] as const

export function PostsPage() {
  const [status, set_status] = useState<(typeof STATES)[number]>('published')
  const list = usePaged((cursor, signal) => api.get<Page<StaffPostRow>>('/console/posts', { status, cursor }, signal), [status])
  return (
    <div className="stack">
      <h1>Released posts</h1>
      <StatusTabs label="Post state" value={status} options={STATES} on_change={set_status} />
      <ListShell {...list} key_of={(row) => row.card.id} empty={`No ${status} posts.`} row={(row) => (
        <>
          <span className={`status ${row.status}`}>{row.status}</span>
          <span className="grow"><Link to={`/posts/${row.card.id}`}>{row.card.title}</Link><span className="hint" style={{ display: 'block' }}>{row.card.author.display_name} · @{row.card.author.handle}</span></span>
        </>
      )} />
    </div>
  )
}

export function PostDetailPage() {
  const { id = '' } = useParams()
  const post = useAsync((signal) => api.get<StaffPost>(`/console/posts/${id}`, undefined, signal), [id])
  const [action, set_action] = useState<'hide' | 'clear'>()
  const [current, set_current] = useState<StaffPost>()
  const shown = current ?? post.data

  if (post.loading && !shown) return <Skeletons count={1} />
  if (post.error) return <div className="stack"><ErrorNotice error={post.error} retry={post.reload} /><Link to="/posts">Back to posts</Link></div>
  const data = shown!

  return (
    <div className="stack">
      <Link to="/posts">← Released posts</Link>
      <h1>{data.article.title}</h1>
      <p className="meta"><span className={`status ${data.status}`}>{data.status}</span><span>{data.article.author.display_name}</span><span>/{data.article.slug}</span></p>
      <div className="row">
        {data.status === 'published' && <button type="button" className="btn btn-danger" onClick={() => set_action('hide')}>Hide post</button>}
        {data.status === 'hidden' && <button type="button" className="btn btn-primary" onClick={() => set_action('clear')}>Clear (returns to archived)</button>}
        {data.status === 'archived' && <span className="hint">Archived posts are read-only.</span>}
      </div>
      {/* Server-sanitized HTML, the last released body. */}
      <article className="panel lg prose" dangerouslySetInnerHTML={{ __html: data.article.html }} />
      <ReasonDialog open={action !== undefined} title={action === 'hide' ? 'Hide this post' : 'Clear this post'} danger={action === 'hide'} confirm_label={action === 'hide' ? 'Hide post' : 'Clear post'}
        summary={action === 'hide' ? 'Readers will no longer see it. The author is told it was hidden.' : 'The post returns to the author as archived. They can publish it again.'}
        on_cancel={() => set_action(undefined)}
        on_confirm={async (reason) => { set_current(await api.post<StaffPost>(`/console/posts/${id}/decision`, { action, version: data.version, reason })); set_action(undefined) }} />
    </div>
  )
}
