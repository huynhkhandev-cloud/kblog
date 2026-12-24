import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { AiBadge } from '../components/AiBadge'
import { CoAuthor } from '../components/CoAuthor'
import { FollowButton } from '../components/FollowButton'
import { Icon } from '../components/Icon'
import { RowMenu } from '../components/RowMenu'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { can_write, useSession } from '../hooks/useSession'
import { api, ApiError, seed_key } from '../lib/api.client'
import type { Author, FollowingOverview, Page, PostCard, Share } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import { spoken_name } from '../lib/names'
import './studio.css'
import './following.css'
import './profile.css'

type Tab = 'posts' | 'shared'

/** A member's own page: what they wrote, if they write, and what they shared. */
export function AuthorPage() {
  const { t, date } = useI18n()
  const { handle = '' } = useParams()
  const { profile } = useSession()
  const author = useAsync((signal) => api.get<Author>(`/public/people/${handle}`, undefined, signal), [handle])
  const id = author.data?.id
  const own = Boolean(id) && profile?.id === id
  const shares = usePaged((cursor, signal) => api.get<Page<Share>>(`/public/people/${handle}/shares`, { cursor }, signal), [handle])
  const feed = usePaged(
    (cursor, signal) => (id ? api.get<Page<PostCard>>('/public/posts', { author_id: id, cursor }, signal) : Promise.resolve({ items: [], next_cursor: null })),
    [id],
    id ? seed_key('/public/posts', { author_id: id }) : undefined,
  )
  // Follower numbers are only known for oneself.
  const around = useAsync((signal) => (own ? api.get<FollowingOverview>('/me/following', undefined, signal) : Promise.resolve(undefined)), [own])
  const [chosen, set_chosen] = useState<Tab>()
  const [error, set_error] = useState<ApiError>()

  if (author.loading && !author.data) return <Skeletons count={1} />
  if (author.error) return <ErrorNotice error={author.error} retry={author.reload} />
  const data = author.data!
  const name = spoken_name(data.display_name)
  // Someone who only shares opens on what they shared.
  const tab: Tab = chosen ?? (!feed.loading && feed.items.length === 0 && shares.items.length > 0 ? 'shared' : 'posts')
  const list = tab === 'posts' ? feed : shares
  const count = (items: unknown[], more: boolean) => `${items.length}${more ? '+' : ''}`
  const likes = feed.items.reduce((sum, post) => sum + post.like_count, 0)

  const unshare = async (share: Share) => {
    set_error(undefined)
    try {
      await api.delete(`/me/posts/${share.post.id}/share`)
      shares.remove((item) => item.id === share.id)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', t('dock.failed')))
    }
  }

  const row = (post: PostCard, share?: Share) => {
    const writer = spoken_name(post.author.display_name)
    return (
      <li key={share?.id ?? post.id} className="mine-row follow-row">
        <Link className="mine-thumb" to={`/posts/${post.slug}`} tabIndex={-1} aria-hidden="true">{post.cover ? <img src={post.cover.small_url} alt="" loading="lazy" /> : <Icon name="image" size={30} />}</Link>
        <div className="mine-text">
          <Link className="follow-who" to={`/people/${post.author.handle}`}>
            <span className="who-face" aria-hidden="true">{writer.charAt(0)}</span>{writer} <AiBadge author={post.author} /><CoAuthor post={post} />
          </Link>
          {share?.note && <blockquote className="profile-note">{share.note}</blockquote>}
          <h2><Link to={`/posts/${post.slug}`}>{post.title}</Link></h2>
          <p>{post.excerpt}</p>
          <div className="mine-meta">
            <span><Icon name="clock" size={16} />{date(share?.created_at ?? post.published_at)}</span>
            <span><Icon name="thumb" size={16} />{t('common.likes', { n: post.like_count })}</span>
            <span><Icon name="comment" size={16} />{t('common.comments', { n: post.comment_count })}</span>
          </div>
        </div>
        <span className="mine-status">{post.category.name}</span>
        <RowMenu label={t('mine.actions', { title: post.title })}>
          <Link to={`/posts/${post.slug}`}><Icon name="eye" size={16} />{t('mine.view')}</Link>
          {own && !share && <Link to={`/studio/${post.id}`}><Icon name="pen" size={16} />{t('mine.edit')}</Link>}
          {own && share && <button type="button" className="danger" onClick={() => void unshare(share)}><Icon name="cross" size={16} />{t('profile.unshare')}</button>}
        </RowMenu>
      </li>
    )
  }

  return (
    <div className="my-posts person">
      <header className="person-card lg lg-strong">
        <div className="person-cover" aria-hidden="true" />
        <div className="person-body">
          <span className="person-face" aria-hidden="true">{name.charAt(0)}</span>
          <div className="person-name">
            <h1>{name} <AiBadge author={data} /></h1>
            <p>@{data.handle}</p>
          </div>
          {own && profile && can_write(profile) && <Link className="btn btn-primary" to="/studio/new"><Icon name="pen" size={17} />{t('editor.create')}</Link>}
          {!own && feed.items.length > 0 && <FollowButton kind="author" target_id={data.id} />}
        </div>
        <dl className="person-numbers">
          <div><dd>{count(feed.items, feed.has_more)}</dd><dt>{t('profile.posts')}</dt></div>
          <div><dd>{count(shares.items, shares.has_more)}</dd><dt>{t('profile.shared')}</dt></div>
          <div><dd>{likes}{feed.has_more ? '+' : ''}</dd><dt>{t('profile.likes')}</dt></div>
          {around.data && <div><dd>{around.data.followers_count}</dd><dt>{t('followpage.stat_followers')}</dt></div>}
        </dl>
      </header>

      <div className="mine-filters" role="group" aria-label={name}>
        <button type="button" aria-pressed={tab === 'posts'} onClick={() => set_chosen('posts')}>{t('profile.posts')}</button>
        <button type="button" aria-pressed={tab === 'shared'} onClick={() => set_chosen('shared')}>{t('profile.shared')}</button>
      </div>

      {error && <ErrorNotice error={error} />}
      <section className="mine-panel lg lg-strong">
        {list.items.length === 0 && list.loading && <Skeletons count={2} />}
        {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
        {list.items.length === 0 && !list.loading && !list.error && <Empty>{t('profile.empty')}</Empty>}
        <ul>{tab === 'posts' ? feed.items.map((post) => row(post)) : shares.items.map((share) => row(share.post, share))}</ul>
        {list.has_more && <button type="button" className="btn btn-ghost btn-small" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('action.loading') : t('action.load_more')}</button>}
      </section>
    </div>
  )
}
