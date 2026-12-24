import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../lib/api.client'
import type { PostCard, ViewerState } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'
import { AiBadge } from '../AiBadge'
import { CoAuthor } from '../CoAuthor'
import { Avatar } from '../article/Avatar'
import { CommentSection } from '../article/CommentSection'
import { ShareDialog } from '../article/ShareDialog'
import { Icon } from '../Icon'

/** One story in the signed-in feed, with its actions underneath and comments that open in place. */
export function FeedCard({ post }: { post: PostCard }) {
  const { t, date } = useI18n()
  const [liked, set_liked] = useState<boolean>()
  const [likes, set_likes] = useState(post.like_count)
  const [talking, set_talking] = useState(false)
  const [note, set_note] = useState('')
  const share = useRef<HTMLDialogElement>(null)
  const link = `/posts/${post.slug}`
  const author = `/people/${post.author.handle}`

  useEffect(() => {
    const controller = new AbortController()
    api.get<ViewerState>(`/me/posts/${post.id}/state`, undefined, controller.signal).then((state) => set_liked(state.liked), () => undefined)
    return () => controller.abort()
  }, [post.id])

  const like = async () => {
    if (liked === undefined) return
    try {
      if (liked) await api.delete(`/me/posts/${post.id}/like`)
      else await api.post(`/me/posts/${post.id}/like`)
      set_liked(!liked)
      set_likes((count) => Math.max(0, count + (liked ? -1 : 1)))
    } catch {
      set_note(t('dock.failed'))
    }
  }

  return (
    <article className="feed-card lg lg-strong">
      <header className="feed-head">
        <Link to={author} tabIndex={-1} aria-hidden="true"><Avatar name={post.author.display_name} /></Link>
        <div>
          <p><Link to={author}>{spoken_name(post.author.display_name)}</Link><AiBadge author={post.author} /><CoAuthor post={post} /></p>
          <small><Link to={link}><time dateTime={post.published_at}>{date(post.published_at)}</time></Link> · <Link to={`/categories/${post.category.slug}`}>{post.category.name}</Link></small>
        </div>
      </header>
      <div className="feed-body">
        <h2><Link to={link}>{post.title}</Link></h2>
        <p>{post.excerpt} <Link to={link} className="feed-more">{t('feed.more')}</Link></p>
      </div>
      {post.cover && (
        <Link to={link} className="feed-photo" tabIndex={-1}>
          <img src={post.cover.large_url} alt={post.cover.alt} width={post.cover.large.width} height={post.cover.large.height} loading="lazy" />
        </Link>
      )}
      <div className="feed-counts">
        <span>{likes > 0 && <><span aria-hidden="true">👍</span> {likes}</>}</span>
        <button type="button" onClick={() => set_talking(true)}>{t('common.comments', { n: post.comment_count })}</button>
      </div>
      <div className="feed-actions">
        <button type="button" className="feed-action" aria-pressed={liked ?? false} onClick={() => void like()}><Icon name="thumb" />{t('react.like')}</button>
        <button type="button" className="feed-action" aria-expanded={talking} onClick={() => set_talking((open) => !open)}><Icon name="comment" />{t('dock.comment')}</button>
        <button type="button" className="feed-action" onClick={() => share.current?.showModal()}><Icon name="share" />{t('comments.share')}</button>
      </div>
      {note && <p className="feed-note" role="status">{note}</p>}
      {talking && <CommentSection post_id={post.id} embedded />}
      <ShareDialog ref={share} post_id={post.id} title={post.title} on_done={set_note} />
    </article>
  )
}
