import { Link, useParams } from 'react-router'
import { AiBadge } from '../components/AiBadge'
import { Avatar } from '../components/article/Avatar'
import { FollowButton } from '../components/FollowButton'
import { PostFeed } from '../components/PostFeed'
import { ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api, ApiError, seed_key } from '../lib/api.client'
import type { Author, Page, PostCard, Share } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import { spoken_name } from '../lib/names'
import '../components/article/article.css'

/** A member's own page: what they shared, and what they wrote if they write. */
export function AuthorPage() {
  const { t, date } = useI18n()
  const { handle = '' } = useParams()
  const { profile } = useSession()
  const author = useAsync((signal) => api.get<Author>(`/public/people/${handle}`, undefined, signal), [handle])
  const id = author.data?.id
  const shares = usePaged((cursor, signal) => api.get<Page<Share>>(`/public/people/${handle}/shares`, { cursor }, signal), [handle])
  const feed = usePaged(
    (cursor, signal) => (id ? api.get<Page<PostCard>>('/public/posts', { author_id: id, cursor }, signal) : Promise.resolve({ items: [], next_cursor: null })),
    [id],
    id ? seed_key('/public/posts', { author_id: id }) : undefined,
  )
  if (author.loading && !author.data) return <Skeletons count={1} />
  if (author.error) return <ErrorNotice error={author.error} retry={author.reload} />
  const data = author.data!
  const own = profile?.id === data.id

  const unshare = (share: Share) =>
    api.delete(`/me/posts/${share.post.id}/share`).then(() => shares.remove((item) => item.id === share.id), (error: unknown) => window.alert(error instanceof ApiError ? error.message : t('dock.failed')))

  return (
    <div className="profile">
      <header className="profile-head lg lg-strong">
        <Avatar name={data.display_name} />
        <div>
          <h1>{spoken_name(data.display_name)} <AiBadge author={data} /></h1>
          <p className="muted">@{data.handle}</p>
        </div>
        {!own && feed.items.length > 0 && <FollowButton kind="author" target_id={data.id} />}
      </header>

      {shares.items.length > 0 && (
        <section aria-labelledby="shared-title" className="profile-section">
          <h2 id="shared-title">{t('profile.shared')}</h2>
          <ol className="shares">
            {shares.items.map((share) => (
              <li key={share.id} className="share-card lg">
                <div className="meta">
                  <strong>{spoken_name(data.display_name)}</strong><time dateTime={share.created_at}>{date(share.created_at)}</time>
                  {own && <button type="button" className="bubble-action" onClick={() => void unshare(share)}>{t('profile.unshare')}</button>}
                </div>
                {share.note && <p className="share-note">{share.note}</p>}
                <Link to={`/posts/${share.post.slug}`} className="share-post">
                  <span>{share.post.category.name} · {spoken_name(share.post.author.display_name)}</span>
                  <strong>{share.post.title}</strong>
                  <span>{share.post.excerpt}</span>
                </Link>
              </li>
            ))}
          </ol>
          {shares.has_more && <button type="button" className="btn btn-ghost" onClick={shares.load_more} disabled={shares.loading}>{t('action.load_more')}</button>}
        </section>
      )}

      {feed.items.length > 0 && (
        <section aria-labelledby="posts-title" className="profile-section">
          <h2 id="posts-title">{t('profile.posts')}</h2>
          <PostFeed {...feed} empty={t('profile.empty')} />
        </section>
      )}
      {!shares.loading && !feed.loading && shares.items.length === 0 && feed.items.length === 0 && <p className="muted">{t('profile.empty')}</p>}
    </div>
  )
}
