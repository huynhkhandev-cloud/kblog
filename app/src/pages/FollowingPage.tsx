import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { AiBadge } from '../components/AiBadge'
import { CoAuthor } from '../components/CoAuthor'
import { Icon } from '../components/Icon'
import { RowMenu } from '../components/RowMenu'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, ApiError } from '../lib/api.client'
import type { Follow, FollowingOverview, Page, PostCard } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import { spoken_name } from '../lib/names'
import './studio.css'
import './following.css'

interface Around {
  overview?: FollowingOverview
  /** Runs a change, then refreshes whatever it touched. */
  act: (change: () => Promise<unknown>, after?: () => void) => Promise<void>
  error?: ApiError
}

function useAround(): Around {
  const { t } = useI18n()
  const overview = useAsync((signal) => api.get<FollowingOverview>('/me/following', undefined, signal), [])
  const [error, set_error] = useState<ApiError>()
  const act = async (change: () => Promise<unknown>, after?: () => void) => {
    set_error(undefined)
    try {
      await change()
      overview.reload()
      after?.()
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', t('dock.failed')))
    }
  }
  return { overview: overview.data, act, error }
}

function Layout({ around, on_follow, children }: { around: Around; on_follow?: () => void; children: ReactNode }) {
  const { t } = useI18n()
  const { overview } = around
  return (
    <div className="following">
      <div className="following-main">
        <header className="mine-head">
          <span className="mine-tile lg lg-strong" aria-hidden="true"><Icon name="users" size={32} /></span>
          <div>
            <h1>{t('nav.following')}</h1>
            <p>{t('followpage.subtitle')}</p>
          </div>
        </header>
        <nav className="mine-filters" aria-label={t('nav.following')}>
          <NavLink to="/following" end>{t('followpage.feed')}</NavLink>
          <NavLink to="/following/manage">{t('followpage.manage')}</NavLink>
        </nav>
        {around.error && <ErrorNotice error={around.error} />}
        <section className="mine-panel lg lg-strong">{children}</section>
      </div>

      {overview && (
        <aside className="following-side">
          {overview.suggestions.length > 0 && (
            <section className="side-box lg lg-strong">
              <header><h2>{t('followpage.suggest')}</h2><Link to="/search">{t('followpage.more')}<Icon name="arrow" size={15} /></Link></header>
              <ul>
                {overview.suggestions.map((writer) => (
                  <li key={writer.id}>
                    <span className="who-face" aria-hidden="true">{spoken_name(writer.display_name).charAt(0)}</span>
                    <Link className="who-name" to={`/people/${writer.handle}`}>
                      <strong>{spoken_name(writer.display_name)} <AiBadge author={writer} /></strong>
                      <small>{t('followpage.followers', { n: writer.followers })}</small>
                    </Link>
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => void around.act(() => api.post(`/me/follows/author/${writer.id}`), on_follow)}>{t('follow.off')}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="side-box lg lg-strong">
            <h2>{t('followpage.stats')}</h2>
            <dl>
              <div><dd>{overview.following_count}</dd><dt>{t('followpage.stat_following')}</dt></div>
              <div><dd>{overview.new_this_week}</dd><dt>{t('followpage.stat_new')}</dt></div>
              <div><dd>{overview.followers_count}</dd><dt>{t('followpage.stat_followers')}</dt></div>
            </dl>
            <Spark values={overview.daily} label={t('followpage.chart')} />
          </section>
        </aside>
      )}
    </div>
  )
}

const WIDTH = 300
const HEIGHT = 70
const PAD = 6

/** New articles per day over the last two weeks. */
function Spark({ values, label }: { values: number[]; label: string }) {
  const top = Math.max(...values, 1)
  const points = values.map((value, index) => `${PAD + (index * (WIDTH - PAD * 2)) / (values.length - 1)},${HEIGHT - PAD - (value / top) * (HEIGHT - PAD * 2)}`)
  const [last_x, last_y] = points[points.length - 1]!.split(',')
  return (
    <figure className="spark">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${label}: ${values.join(', ')}`}>
        <polygon points={`${PAD},${HEIGHT} ${points.join(' ')} ${WIDTH - PAD},${HEIGHT}`} />
        <polyline points={points.join(' ')} />
        <circle cx={last_x} cy={last_y} r="4" />
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  )
}

export function FollowingPage() {
  const { t, date } = useI18n()
  const feed = usePaged((cursor, signal) => api.get<Page<PostCard>>('/me/feed', { cursor }, signal), [])
  const around = useAround()
  const { overview } = around

  return (
    <Layout around={around} on_follow={feed.reload}>
      {feed.items.length === 0 && feed.loading && <Skeletons count={3} />}
      {feed.error && <ErrorNotice error={feed.error} retry={feed.retry} />}
      {feed.items.length === 0 && !feed.loading && !feed.error && <Empty>{t('followpage.empty')}</Empty>}
      <ul>
        {feed.items.map((post) => {
          const by_author = overview?.author_ids.includes(post.author.id)
          const tag = overview?.tags.find((item) => post.tags.some((mine) => mine.id === item.id))
          const name = spoken_name(post.author.display_name)
          return (
            <li key={post.id} className="mine-row follow-row">
              <Link className="mine-thumb" to={`/posts/${post.slug}`} tabIndex={-1} aria-hidden="true">{post.cover ? <img src={post.cover.small_url} alt="" loading="lazy" /> : <Icon name="image" size={30} />}</Link>
              <div className="mine-text">
                <Link className="follow-who" to={`/people/${post.author.handle}`}>
                  <span className="who-face" aria-hidden="true">{name.charAt(0)}</span>{name} <AiBadge author={post.author} /><CoAuthor post={post} />
                </Link>
                <h2><Link to={`/posts/${post.slug}`}>{post.title}</Link></h2>
                <p>{post.excerpt}</p>
                <div className="mine-meta">
                  <span><Icon name="clock" size={16} />{date(post.published_at)}</span>
                  <span><Icon name="thumb" size={16} />{t('common.likes', { n: post.like_count })}</span>
                  <span><Icon name="comment" size={16} />{t('common.comments', { n: post.comment_count })}</span>
                </div>
              </div>
              {(by_author || tag) ? <span className="mine-status published">{by_author ? t('follow.on') : `#${tag!.name}`}</span> : <span />}
              <RowMenu label={t('mine.actions', { title: post.title })}>
                <Link to={`/posts/${post.slug}`}><Icon name="eye" size={16} />{t('mine.view')}</Link>
                <button type="button" onClick={() => void around.act(() => api.post(`/me/posts/${post.id}/bookmark`))}><Icon name="bookmark" size={16} />{t('followpage.save')}</button>
                {by_author && <button type="button" className="danger" onClick={() => void around.act(() => api.delete(`/me/follows/author/${post.author.id}`), feed.reload)}><Icon name="cross" size={16} />{t('followpage.unfollow', { name })}</button>}
                {tag && <button type="button" className="danger" onClick={() => void around.act(() => api.delete(`/me/follows/tag/${tag.id}`), feed.reload)}><Icon name="cross" size={16} />{t('followpage.unfollow', { name: `#${tag.name}` })}</button>}
              </RowMenu>
            </li>
          )
        })}
      </ul>
      {feed.items.length > 0 && (
        <footer className="mine-foot">
          {feed.has_more && <button type="button" className="btn btn-ghost btn-small" onClick={feed.load_more} disabled={feed.loading}>{feed.loading ? t('action.loading') : t('action.load_more')}</button>}
          <span>{t('mine.showing', { n: feed.items.length })}</span>
        </footer>
      )}
    </Layout>
  )
}

export function FollowManagePage() {
  const { t, date } = useI18n()
  const follows = usePaged((cursor, signal) => api.get<Page<Follow>>('/me/follows', { cursor }, signal), [])
  const around = useAround()
  const remove = (follow: Follow) => around.act(
    () => api.delete(`/me/follows/${follow.kind}/${follow.target_id}`),
    () => follows.remove((item) => item.target_id === follow.target_id && item.kind === follow.kind),
  )

  return (
    <Layout around={around} on_follow={follows.reload}>
      {follows.items.length === 0 && follows.loading && <Skeletons count={2} />}
      {follows.error && <ErrorNotice error={follows.error} retry={follows.retry} />}
      {follows.items.length === 0 && !follows.loading && !follows.error && <Empty>{t('followpage.nobody')}</Empty>}
      <ul>
        {follows.items.map((follow) => (
          <li key={`${follow.kind}:${follow.target_id}`} className="mine-row manage-row">
            <span className="who-face" aria-hidden="true">{follow.kind === 'tag' ? '#' : spoken_name(follow.label).charAt(0)}</span>
            <div className="mine-text">
              <h2>{follow.kind === 'tag' ? `#${follow.label}` : spoken_name(follow.label)}</h2>
              <p>{t(follow.kind === 'tag' ? 'followpage.kind_tag' : 'followpage.kind_author')} · {date(follow.created_at)}</p>
            </div>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => void remove(follow)}>{t('followpage.stop')}</button>
          </li>
        ))}
      </ul>
      {follows.has_more && <button type="button" className="btn btn-ghost btn-small" onClick={follows.load_more}>{t('action.load_more')}</button>}
    </Layout>
  )
}
