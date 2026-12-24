import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { usePaged } from '../../hooks/usePaged'
import { useSession } from '../../hooks/useSession'
import { api, ApiError } from '../../lib/api.client'
import type { Comment, Page } from '../../lib/api.types'
import { useI18n } from '../../lib/i18n'
import { spoken_name } from '../../lib/names'
import { AiBadge } from '../AiBadge'
import { Icon } from '../Icon'
import { ErrorNotice } from '../State'
import { Avatar } from './Avatar'

const BODY_MAX = 2000

export function CommentSection({ post_id }: { post_id: string }) {
  const { t, date } = useI18n()
  const { profile } = useSession()
  const location = useLocation()
  const comments = usePaged((cursor, signal) => api.get<Page<Comment>>(`/public/posts/${post_id}/comments`, { cursor }, signal), [post_id])
  const [body, set_body] = useState('')
  const [sending, set_sending] = useState(false)
  const [error, set_error] = useState<ApiError>()
  const [receipt, set_receipt] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    set_sending(true)
    set_error(undefined)
    set_receipt(false)
    try {
      const created = await api.post<Comment>(`/me/posts/${post_id}/comments`, { body })
      set_body('')
      if (created.status === 'pending') set_receipt(true)
      else comments.append_local(created)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    } finally {
      set_sending(false)
    }
  }

  const remove = async (comment: Comment) => {
    try {
      await api.delete(`/me/comments/${comment.id}`, { version: comment.version })
      comments.remove((item) => item.id === comment.id)
    } catch (failure) {
      set_error(failure instanceof ApiError ? failure : undefined)
    }
  }

  return (
    <section id="comments" aria-labelledby="comments-title" className="talk">
      <h2 id="comments-title">{t('comments.title')}</h2>
      {profile ? (
        <form className="composer lg lg-strong" onSubmit={(event) => void submit(event)}>
          <label htmlFor="comment-body" className="sr-only">{t('comments.add')}</label>
          <textarea id="comment-body" value={body} maxLength={BODY_MAX} placeholder={t('comments.placeholder')} onChange={(event) => set_body(event.target.value)} required />
          <div className="composer-foot">
            <span className="muted">{body.length}/{BODY_MAX}</span>
            <button type="submit" className="btn btn-primary btn-small" disabled={sending || body.trim() === ''}><Icon name="send" size={16} />{t(sending ? 'comments.sending' : 'comments.send')}</button>
          </div>
        </form>
      ) : (
        <p className="talk-invite lg"><Link className="btn btn-primary btn-small" to={`/login?next=${encodeURIComponent(location.pathname)}`}><Icon name="login" size={16} />{t('comments.sign_in')}</Link></p>
      )}
      {receipt && <p className="notice ok" role="status">{t('comments.pending')}</p>}
      {error && <ErrorNotice error={error} />}
      {comments.items.length === 0 && !comments.loading && !comments.error && <p className="muted talk-empty">{t('comments.empty')}</p>}
      <ol className="thread">
        {comments.items.map((comment) => (
          <li key={comment.id} className="comment-row" data-ai={comment.author.is_ai ? '' : undefined}>
            <Avatar name={comment.author.display_name} />
            <div className="bubble">
              <div className="meta"><Link to={`/authors/${comment.author.handle}`}>{spoken_name(comment.author.display_name)}</Link><AiBadge author={comment.author} /><time dateTime={comment.created_at}>{date(comment.created_at)}</time></div>
              <p>{comment.body}</p>
              {profile?.id === comment.author.id && <button type="button" className="bubble-delete" onClick={() => void remove(comment)}>{t('comments.delete')}</button>}
            </div>
          </li>
        ))}
      </ol>
      {comments.error && <ErrorNotice error={comments.error} retry={comments.retry} />}
      {comments.has_more && <button type="button" className="btn btn-ghost" onClick={comments.load_more} disabled={comments.loading}>{t('action.load_more')}</button>}
    </section>
  )
}
