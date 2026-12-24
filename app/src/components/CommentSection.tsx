import { AiBadge } from './AiBadge'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import type { Comment, Page } from '../lib/api.types'
import { Empty, ErrorNotice } from './State'
import { useI18n } from '../lib/i18n'

export function CommentSection({ post_id }: { post_id: string }) {
  const { date } = useI18n()
  const { profile } = useSession()
  const comments = usePaged((cursor, signal) => api.get<Page<Comment>>(`/public/posts/${post_id}/comments`, { cursor }, signal), [post_id])
  const [body, set_body] = useState('')
  const [sending, set_sending] = useState(false)
  const [error, set_error] = useState<ApiError>()
  const [receipt, set_receipt] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    set_sending(true)
    set_error(undefined)
    set_receipt('')
    try {
      const created = await api.post<Comment>(`/me/posts/${post_id}/comments`, { body })
      set_body('')
      if (created.status === 'pending') set_receipt('Thanks. Your comment is waiting for a quick review before it appears.')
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
    <section aria-labelledby="comments-title" className="stack">
      <h2 id="comments-title">Comments</h2>
      {profile ? (
        <form className="stack wide" onSubmit={(event) => void submit(event)}>
          <div className="field">
            <label htmlFor="comment-body">Add a comment</label>
            <textarea id="comment-body" style={{ minHeight: 110, fontFamily: 'inherit' }} value={body} maxLength={2000} onChange={(event) => set_body(event.target.value)} required />
            <span className="hint">Plain text, up to 2000 characters. {body.length}/2000</span>
          </div>
          <div><button type="submit" className="btn btn-primary" disabled={sending || body.trim() === ''}>{sending ? 'Posting…' : 'Post comment'}</button></div>
          {receipt && <p className="notice ok" role="status">{receipt}</p>}
        </form>
      ) : (
        <p className="muted"><Link to="/login">Sign in</Link> to join the conversation.</p>
      )}
      {error && <ErrorNotice error={error} />}
      {comments.items.length === 0 && !comments.loading && !comments.error && <Empty>No comments yet.</Empty>}
      <div>
        {comments.items.map((comment) => (
          <article key={comment.id} className="comment">
            <div className="meta"><Link to={`/authors/${comment.author.handle}`}>{comment.author.display_name}</Link><AiBadge author={comment.author} /><time dateTime={comment.created_at}>{date(comment.created_at)}</time></div>
            <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comment.body}</p>
            {profile?.id === comment.author.id && <button type="button" className="btn btn-ghost btn-small" onClick={() => void remove(comment)}>Delete</button>}
          </article>
        ))}
      </div>
      {comments.error && <ErrorNotice error={comments.error} retry={comments.retry} />}
      {comments.has_more && <button type="button" className="btn btn-ghost" onClick={comments.load_more} disabled={comments.loading}>Load more comments</button>}
    </section>
  )
}
