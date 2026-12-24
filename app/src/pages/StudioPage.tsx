import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { PostModal } from '../components/PostModal'
import { RowMenu } from '../components/RowMenu'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api, ApiError } from '../lib/api.client'
import type { OwnStatus, OwnSummary, Page } from '../lib/api.types'
import { useI18n } from '../lib/i18n'
import './studio.css'

const STATUSES: Array<OwnStatus | ''> = ['', 'draft', 'published', 'archived', 'hidden']
const MONTH_LIMIT = 50

export function StudioPage() {
  const { t, date } = useI18n()
  const [status, set_status] = useState<OwnStatus | ''>('')
  const list = usePaged((cursor, signal) => api.get<Page<OwnSummary>>('/me/posts', { status: status || undefined, cursor }, signal), [status])
  const published = useAsync((signal) => api.get<Page<OwnSummary>>('/me/posts', { status: 'published', limit: MONTH_LIMIT }, signal), [])
  const [error, set_error] = useState<ApiError>()
  const [doomed, set_doomed] = useState<OwnSummary>()
  const confirm = useRef<HTMLDialogElement>(null)

  const now = new Date()
  const this_month = published.data?.items.filter((post) => {
    const at = new Date(post.published_at ?? 0)
    return at.getMonth() === now.getMonth() && at.getFullYear() === now.getFullYear()
  }).length

  const act = async (change: () => Promise<unknown>, after: () => void) => {
    set_error(undefined)
    try {
      await change()
      after()
      published.reload()
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : new ApiError(0, 'ERROR', t('dock.failed')))
    }
  }
  const archive = (post: OwnSummary) => act(() => api.post(`/me/posts/${post.id}/archive`, { version: post.version }), list.reload)
  const remove = (post: OwnSummary) => act(() => api.delete(`/me/posts/${post.id}`, { version: post.version }), () => list.remove((item) => item.id === post.id))

  return (
    <div className="my-posts">
      <header className="mine-head">
        <span className="mine-tile lg lg-strong" aria-hidden="true"><Icon name="posts" size={32} /></span>
        <div>
          <h1>{t('nav.my_posts')}</h1>
          <p>{t('mine.subtitle')}</p>
        </div>
        <Link className="btn btn-primary mine-new" to="/studio/new"><Icon name="send" size={18} />{t('mine.new')}<Icon name="plus" size={18} /></Link>
      </header>

      <div className="mine-filters" role="group" aria-label={t('mine.filter')}>
        {STATUSES.map((value) => <button key={value || 'all'} type="button" aria-pressed={value === status} onClick={() => set_status(value)}>{t(`mine.status_${value || 'all'}`)}</button>)}
      </div>

      {error && <ErrorNotice error={error} />}
      <section className="mine-panel lg lg-strong">
        {this_month !== undefined && (
          <p className="mine-banner"><span aria-hidden="true"><Icon name="check" size={16} /></span>{t(this_month ? 'mine.this_month' : 'mine.none_this_month', { n: published.data?.next_cursor && this_month === MONTH_LIMIT ? `${MONTH_LIMIT}+` : this_month })}</p>
        )}
        {list.items.length === 0 && list.loading && <Skeletons count={3} />}
        {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
        {list.items.length === 0 && !list.loading && !list.error && <Empty>{t('mine.empty')} <Link to="/studio/new">{t('mine.first')}</Link></Empty>}
        <ul>
          {list.items.map((post) => {
            const title = post.title || t('mine.untitled')
            const editable = post.status !== 'hidden'
            return (
              <li key={post.id} className="mine-row">
                <div className="mine-thumb" aria-hidden="true">{post.cover_url ? <img src={post.cover_url} alt="" loading="lazy" /> : <Icon name="image" size={30} />}</div>
                <div className="mine-text">
                  <h2>{editable ? <Link to={`/studio/${post.id}`}>{title}</Link> : title}</h2>
                  <p>{post.excerpt || t('mine.no_text')}</p>
                  <div className="mine-meta">
                    <span><Icon name="clock" size={16} />{date(post.published_at ?? post.updated_at)}</span>
                    <span><Icon name="thumb" size={16} />{t('common.likes', { n: post.like_count })}</span>
                    <span><Icon name="comment" size={16} />{t('common.comments', { n: post.comment_count })}</span>
                  </div>
                </div>
                <span className={`mine-status ${post.status}`}>{t(`mine.status_${post.status}`)}</span>
                {editable && (
                  <RowMenu label={t('mine.actions', { title })}>
                    <Link to={`/studio/${post.id}`}><Icon name="pen" size={16} />{t('mine.edit')}</Link>
                    {post.status === 'published' && post.slug && <Link to={`/posts/${post.slug}`}><Icon name="eye" size={16} />{t('mine.view')}</Link>}
                    {post.status === 'published' && <button type="button" onClick={() => void archive(post)}><Icon name="bookmark" size={16} />{t('mine.archive')}</button>}
                    <button type="button" className="danger" onClick={() => { set_doomed(post); confirm.current?.showModal() }}><Icon name="cross" size={16} />{t('mine.delete')}</button>
                  </RowMenu>
                )}
              </li>
            )
          })}
        </ul>
        {list.items.length > 0 && (
          <footer className="mine-foot">
            {list.has_more && <button type="button" className="btn btn-ghost btn-small" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('action.loading') : t('action.load_more')}</button>}
            <span>{t('mine.showing', { n: list.items.length })}</span>
          </footer>
        )}
      </section>

      <PostModal ref={confirm} id="delete-post" title={t('mine.delete')}>
        <form method="dialog">
          <p>{t('mine.delete_ask', { title: doomed?.title || t('mine.untitled') })}</p>
          <button type="submit" className="btn btn-danger modal-submit" onClick={() => doomed && void remove(doomed)}>{t('mine.delete')}</button>
          <button type="submit" className="btn btn-ghost modal-submit">{t('action.cancel')}</button>
        </form>
      </PostModal>
    </div>
  )
}
