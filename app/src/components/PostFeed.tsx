import type { ApiError } from '../lib/api.client'
import type { PostCard as PostCardData } from '../lib/api.types'
import { PostCard } from './PostCard'
import { Empty, ErrorNotice, Skeletons } from './State'

interface PostFeedProps {
  items: PostCardData[]
  loading: boolean
  error?: ApiError
  has_more: boolean
  load_more: () => void
  retry: () => void
  empty: string
}

/** Cards with Load more. Already loaded cards stay on screen while the next page loads or fails. */
export function PostFeed({ items, loading, error, has_more, load_more, retry, empty }: PostFeedProps) {
  if (items.length === 0 && loading) return <Skeletons />
  if (items.length === 0 && error) return <ErrorNotice error={error} retry={retry} />
  if (items.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="stack">
      <div className="grid-cards bento">{items.map((post) => <PostCard key={post.id} post={post} />)}</div>
      <p className="sr-only" aria-live="polite">{items.length} articles loaded</p>
      {error && <ErrorNotice error={error} retry={retry} />}
      {has_more && <button type="button" className="btn btn-ghost" onClick={load_more} disabled={loading}>{loading ? 'Loading…' : 'Load more'}</button>}
    </div>
  )
}
