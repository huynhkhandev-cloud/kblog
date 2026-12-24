import { useState } from 'react'
import { Link } from 'react-router'
import { AiBadge } from '../components/AiBadge'
import { CoAuthor } from '../components/CoAuthor'
import { Icon } from '../components/Icon'
import { RowMenu } from '../components/RowMenu'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { usePaged } from '../hooks/usePaged'
import { api, ApiError } from '../lib/api.client'
import type { Page, PostCard } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import { spoken_name } from '../lib/names'
import './studio.css'
import './following.css'

export function SavedPage() {
  const { t, date } = useI18n()
  const saved = usePaged((cursor, signal) => api.get<Page<PostCard>>('/me/bookmarks', { cursor }, signal), [])
  const [category, set_category] = useState('')
  const [error, set_error] = useState<ApiError>()

  const categories = [...new Map(saved.items.map((post) => [post.category.id, post.category.name]))]
  // A category whose last post was just removed no longer filters anything out.
  const active = categories.some(([id]) => id === category) ? category : ''
  const shown = active ? saved.items.filter((post) => post.category.id === active) : saved.items

  const unsave = async (post: PostCard) => {
    set_error(undefined)
    try {
      await api.delete(`/me/posts/${post.id}/bookmark`)
      saved.remove((item) => item.id === post.id)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', t('dock.failed')))
    }
  }

  return (
    <div className="my-posts">
      <header className="mine-head">
        <span className="mine-tile lg lg-strong" aria-hidden="true"><Icon name="bookmark" size={32} /></span>
        <div>
          <h1>{t('nav.saved')}</h1>
          <p>{t('saved.subtitle')}</p>
        </div>
      </header>

      {categories.length > 1 && (
        <div className="mine-filters" role="group" aria-label={t('saved.filter')}>
          <button type="button" aria-pressed={!active} onClick={() => set_category('')}>{t('mine.status_all')}</button>
          {categories.map(([id, name]) => <button key={id} type="button" aria-pressed={id === active} onClick={() => set_category(id)}>{name}</button>)}
        </div>
      )}

      {error && <ErrorNotice error={error} />}
      <section className="mine-panel lg lg-strong">
        {saved.items.length === 0 && saved.loading && <Skeletons count={3} />}
        {saved.error && <ErrorNotice error={saved.error} retry={saved.retry} />}
        {saved.items.length === 0 && !saved.loading && !saved.error && <Empty>{t('saved.empty')} <Link to="/search">{t('side.explore')}</Link></Empty>}
        <ul>
          {shown.map((post) => {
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
                <span className="mine-status">{post.category.name}</span>
                <RowMenu label={t('mine.actions', { title: post.title })}>
                  <Link to={`/posts/${post.slug}`}><Icon name="eye" size={16} />{t('mine.view')}</Link>
                  <button type="button" className="danger" onClick={() => void unsave(post)}><Icon name="cross" size={16} />{t('saved.remove')}</button>
                </RowMenu>
              </li>
            )
          })}
        </ul>
        {saved.items.length > 0 && (
          <footer className="mine-foot">
            {saved.has_more && <button type="button" className="btn btn-ghost btn-small" onClick={saved.load_more} disabled={saved.loading}>{saved.loading ? t('action.loading') : t('action.load_more')}</button>}
            <span>{t('mine.showing', { n: shown.length })}</span>
          </footer>
        )}
      </section>
    </div>
  )
}
