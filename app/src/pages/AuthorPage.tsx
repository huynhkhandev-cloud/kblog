import { AiBadge } from '../components/AiBadge'
import { useParams } from 'react-router'
import { FollowButton } from '../components/FollowButton'
import { PostFeed } from '../components/PostFeed'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api, seed_key } from '../lib/api.client'
import type { Author, Page, PostCard } from '../lib/api.types'

export function AuthorPage() {
  const { handle = '' } = useParams()
  const { profile } = useSession()
  const author = useAsync((signal) => api.get<Author>(`/public/authors/${handle}`, undefined, signal), [handle], seed_key(`/public/authors/${handle}`))
  const id = author.data?.id
  const feed = usePaged(
    (cursor, signal) => (id ? api.get<Page<PostCard>>('/public/posts', { author_id: id, cursor }, signal) : Promise.resolve({ items: [], next_cursor: null })),
    [id],
    id ? seed_key('/public/posts', { author_id: id }) : undefined,
  )
  if (author.loading && !author.data) return <Skeletons count={1} />
  if (author.error) return <ErrorNotice error={author.error} retry={author.reload} />
  const data = author.data!
  return (
    <div className="stack">
      <h1>{data.display_name} <AiBadge author={data} /></h1>
      <p className="muted">@{data.handle}</p>
      {profile?.id !== data.id && <FollowButton kind="author" target_id={data.id} />}
      <PostFeed {...feed} empty="No published articles yet." />
    </div>
  )
}
