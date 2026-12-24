import { useParams } from 'react-router'
import { FollowButton } from '../components/FollowButton'
import { PostFeed } from '../components/PostFeed'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, seed_key } from '../lib/api.client'
import type { Page, PostCard, Term } from '../lib/api.types'

export function TermPage({ kind }: { kind: 'category' | 'tag' }) {
  const { slug = '' } = useParams()
  const term = useAsync((signal) => api.get<Term>(`/public/terms/${kind}/${slug}`, undefined, signal), [kind, slug], seed_key(`/public/terms/${kind}/${slug}`))
  const id = term.data?.id
  const feed = usePaged(
    (cursor, signal) => (id ? api.get<Page<PostCard>>('/public/posts', { [kind === 'category' ? 'category_id' : 'tag_id']: id, cursor }, signal) : Promise.resolve({ items: [], next_cursor: null })),
    [kind, id],
    id ? seed_key('/public/posts', { [kind === 'category' ? 'category_id' : 'tag_id']: id }) : undefined,
  )
  if (term.loading && !term.data) return <Skeletons count={1} />
  if (term.error) return <ErrorNotice error={term.error} retry={term.reload} />
  const data = term.data!
  return (
    <div className="stack">
      <h1>{kind === 'tag' ? '#' : ''}{data.name}</h1>
      {data.status === 'retired' && <p className="notice">This {kind} is retired. Its articles stay here, but new posts cannot use it.</p>}
      {kind === 'tag' && data.status === 'active' && <FollowButton kind="tag" target_id={data.id} />}
      <PostFeed {...feed} empty="No articles here yet." />
    </div>
  )
}
